/* Seeded game rules. No timers, DOM, or storage. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArcadeEngine = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function randomIndex(seed) {
    return function (length) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * length);
    };
  }

  const LANES = 5, WIDTH = 420, SHIP_Y = 342;
  const center = lane => (lane + 0.5) * WIDTH / LANES;
  const clampLane = lane => Math.min(LANES - 1, Math.max(0, lane));

  class Drift {
    constructor(seed) {
      this.pick = randomIndex(seed);
      this.state = 'ready';
      this.lane = this.signal = 2;
      this.x = center(this.lane);
      this.lives = 3;
      this.charge = this.streak = this.score = this.passed = 0;
      this.distance = this.invulnerable = 0;
      this.rows = [];
      this.spawn(76);
      this.spawn(-124);
    }

    get level() { return 1 + Math.floor(this.passed / 8); }
    get speed() { return Math.min(370, 155 + (this.level - 1) * 26); }

    spawn(y) {
      // Following the signals is always a safe route, even at top speed.
      this.signal = clampLane(this.signal + this.pick(3) - 1);
      const lanes = [0, 1, 2, 3, 4].filter(lane => lane !== this.signal);
      const rocks = [];
      const count = Math.min(4, 1 + this.pick(2) + Math.floor(this.level / 2));
      while (rocks.length < count) rocks.push(lanes.splice(this.pick(lanes.length), 1)[0]);
      this.rows.push({ y, rocks, signal: this.signal, collected: false, passed: false });
    }

    steer(lane) {
      if (this.state === 'playing') this.lane = clampLane(lane);
    }

    // Called at a fixed 120 Hz so contacts don't depend on the display refresh rate.
    tick() {
      if (this.state !== 'playing') return;
      const dy = this.speed / 120;
      this.distance += dy;
      this.invulnerable = Math.max(0, this.invulnerable - 1);
      this.x += Math.max(-6, Math.min(6, center(this.lane) - this.x));
      for (const row of this.rows) {
        row.y += dy;
        if (row.passed) continue;
        if (row.y > SHIP_Y + 32) {
          row.passed = true;
          this.passed++;
          this.score += 5;
          if (!row.collected) this.streak = 0;
          continue;
        }
        if (row.y < SHIP_Y - 32) continue;
        const touching = lane => Math.hypot(this.x - center(lane), SHIP_Y - row.y) < 30;
        if (!row.collected && touching(row.signal)) {
          row.collected = true;
          this.streak = Math.min(5, this.streak + 1);
          this.score += 25 * this.streak;
          this.charge = Math.min(3, this.charge + 1);
        }
        if (!this.invulnerable && row.rocks.some(touching)) {
          if (this.charge === 3) this.charge = 0;
          else this.lives--;
          this.streak = 0;
          this.invulnerable = 120;
          if (!this.lives) this.state = 'lost';
        }
      }
      if (this.rows[0].y > WIDTH + 32) this.rows.shift();
      const last = this.rows[this.rows.length - 1];
      if (last.y >= 168) this.spawn(last.y - 200);
    }
  }

  // A four-bit mask records the wires at north, east, south, west respectively.
  const rotate = mask => ((mask << 1) & 15) | (mask >> 3);
  function neighbors(index, size) {
    const edges = [];
    if (index >= size) edges.push([index - size, 1, 4]);
    if (index % size < size - 1) edges.push([index + 1, 2, 8]);
    if (index < size * (size - 1)) edges.push([index + size, 4, 1]);
    if (index % size) edges.push([index - 1, 8, 2]);
    return edges;
  }

  class Relay {
    constructor(size, seed) {
      const pick = randomIndex(seed);
      this.size = size;
      this.source = Math.floor((size - 1) / 2) * (size + 1);
      this.history = [];
      this.solution = Array(size * size).fill(0);
      this.order = [this.source];

      // Grow a spanning tree from the battery, then scramble only by rotation.
      const frontier = [];
      const extend = from => {
        for (const edge of neighbors(from, size)) frontier.push([from, ...edge]);
      };
      extend(this.source);
      while (frontier.length) {
        const [from, to, out, back] = frontier.splice(pick(frontier.length), 1)[0];
        if (this.solution[to]) continue;
        this.solution[from] |= out;
        this.solution[to] |= back;
        this.order.push(to);
        extend(to);
      }
      this.tiles = this.solution.map((mask, i) => {
        if (i === this.source || i === this.order[1]) return mask;
        for (let n = pick(4); n > 0; n--) mask = rotate(mask);
        return mask;
      });
      this.connect();
      if (this.won) {
        const leaf = this.order[this.order.length - 1];
        this.tiles[leaf] = rotate(this.tiles[leaf]);
        this.connect();
      }
    }

    connect() {
      this.lit = new Set([this.source]);
      for (const i of this.lit) {
        for (const [j, out, back] of neighbors(i, this.size)) {
          if ((this.tiles[i] & out) && (this.tiles[j] & back)) this.lit.add(j);
        }
      }
      // A tree has exactly N-1 wire pairs. Reaching all N tiles uses every end.
      this.won = this.lit.size === this.tiles.length;
    }

    turn(i) {
      if (this.won || i === this.source || !this.tiles[i] || this.tiles[i] === 15) return;
      this.history.push([i, this.tiles[i]]);
      this.tiles[i] = rotate(this.tiles[i]);
      this.connect();
    }

    undo() {
      if (this.won || !this.history.length) return;
      const [i, mask] = this.history.pop();
      this.tiles[i] = mask;
      this.connect();
    }

    hint() {
      if (this.won) return null;
      const index = this.order.find(i => this.tiles[i] !== this.solution[i]);
      let mask = this.tiles[index], turns = 0;
      while (mask !== this.solution[index]) {
        mask = rotate(mask);
        turns++;
      }
      return { index, turns };
    }
  }

  return { Drift, Relay, center, WIDTH, LANES, SHIP_Y };
});
