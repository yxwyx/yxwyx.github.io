const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Drift, Relay, SHIP_Y, LANES, center } = require('../assets/js/arcade-engine');

test('Drift signals leave a reachable path through every speed and density', () => {
  const game = new Drift(91);
  assert.deepEqual(game.rows, new Drift(91).rows);
  game.state = 'playing';
  for (let t = 0; t < 120 * 110; t++) {
    // A pilot who checks the next signal every 150 ms can follow it to top speed.
    if (t % 18 === 0) {
      const row = game.rows.find(r => !r.passed);
      assert(!row.rocks.includes(row.signal));
      assert.equal(new Set(row.rocks).size, row.rocks.length);
      assert(Math.abs(row.signal - game.lane) <= 1);
      game.steer(row.signal);
    }
    game.tick();
  }
  assert(game.passed > 100);
  assert.equal(game.lives, 3);
  assert.equal(game.charge, 3);
  assert.equal(game.streak, 5);
  assert.equal(game.score, (game.passed + Number(game.rows.some(r => r.collected && !r.passed))) * 125 - 250 + game.passed * 5);
});

test('Drift picks up each diamond once, breaks combos on misses and blocks one hit per shield', () => {
  const game = new Drift(3);
  game.state = 'playing';
  function row(signal, rocks = []) {
    game.rows = [{ y: SHIP_Y, signal, rocks, collected: false, passed: false }];
    game.tick();
  }
  row(2);
  game.tick();
  assert.equal(game.score, 25);
  row(2);
  row(2);
  assert.equal(game.score, 150);
  assert.equal(game.charge, 3);
  row(1);
  for (let t = 0; t < 30; t++) game.tick();
  assert.equal(game.streak, 0);
  row(1, [2]);
  assert.equal(game.lives, 3);
  assert.equal(game.charge, 0);
  for (let t = 0; t < 10; t++) game.tick();
  assert.equal(game.lives, 3);
  for (let n = 2; n >= 0; n--) {
    game.invulnerable = 0;
    row(1, [2]);
    assert.equal(game.lives, n);
  }
  assert.equal(game.state, 'lost');
  const snapshot = JSON.stringify(game);
  game.tick();
  game.steer(3);
  assert.equal(JSON.stringify(game), snapshot);
});

test('Drift respects lane boundaries and freezes before flight and on pause', () => {
  const game = new Drift(0);
  game.tick();
  assert.equal(game.distance, 0);
  game.state = 'playing';
  for (const [target, expected] of [[-1, 0], [LANES, LANES - 1]]) {
    game.steer(target);
    for (let t = 0; t < 60; t++) game.tick();
    assert.equal(game.x, center(expected));
  }
  game.state = 'paused';
  const snapshot = JSON.stringify(game);
  game.steer(0);
  game.tick();
  assert.equal(JSON.stringify(game), snapshot);
});

test('Relay boards are scrambled, connected by matching ports, and solvable with clockwise hints', () => {
  for (const size of [4, 5, 6]) {
    for (let seed = 0; seed < 100; seed++) {
      const game = new Relay(size, seed);
      assert(!game.won);
      assert(game.lit.has(game.source));
      assert(game.tiles.every(mask => mask > 0 && mask <= 15));
      while (!game.won) {
        const { index, turns } = game.hint();
        assert(turns > 0 && turns < 4);
        const before = game.history.length;
        for (let t = 0; t < turns; t++) game.turn(index);
        assert.equal(game.history.length, before + turns);
        assert(game.history.length < 3 * size * size);
      }
      assert.equal(game.hint(), null);
      assert.equal(game.lit.size, size * size);
      for (const [i, ports] of game.tiles.entries()) {
        if (ports & 1) assert(i >= size && (game.tiles[i - size] & 4));
        if (ports & 2) assert(i % size < size - 1 && (game.tiles[i + 1] & 8));
        if (ports & 4) assert(i + size < size * size && (game.tiles[i + size] & 1));
        if (ports & 8) assert(i % size > 0 && (game.tiles[i - 1] & 2));
      }
    }
  }
});

test('Relay undo restores the board and power exactly, and the battery stays fixed', () => {
  const game = new Relay(5, 52);
  const initial = new Relay(5, 52);
  game.turn(game.source);
  assert.deepEqual(game, initial);
  game.turn(game.hint().index);
  assert.notDeepEqual(game.tiles, initial.tiles);
  game.undo();
  assert.deepEqual(game, initial);
});
