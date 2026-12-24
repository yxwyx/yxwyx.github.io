(function () {
  'use strict';

  const { Drift, Relay, LANES, WIDTH, SHIP_Y, center } = window.ArcadeEngine;

  function readScore(key) {
    try { return Math.max(0, parseInt(localStorage.getItem(key), 10) || 0); }
    catch (_) { return 0; }
  }

  function saveScore(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (_) {}
  }

  function openGame(name, setup) {
    if (document.querySelector('dialog[open]')) return;
    const previous = document.activeElement;
    const template = document.getElementById(name + '-game');
    const dialog = template.content.firstElementChild.cloneNode(true);
    const stats = {};
    dialog.querySelectorAll('[data-stat]').forEach(node => { stats[node.dataset.stat] = node; });
    function stat(name, value) {
      if (stats[name].textContent !== String(value)) stats[name].textContent = value;
    }
    document.body.append(dialog);
    document.body.classList.add('arcade-open');
    dialog.querySelector('.arcade-exit').addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dialog.close();
    });
    dialog.showModal();
    const cleanup = setup(dialog, stat);
    dialog.addEventListener('close', () => {
      if (cleanup) cleanup();
      dialog.remove();
      document.body.classList.remove('arcade-open');
      if (previous && previous.isConnected && previous !== document.body) previous.focus({ preventScroll: true });
    });
  }

  function playDrift(dialog, stat) {
    const field = dialog.querySelector('.drift-field');
    const ship = field.querySelector('.drift-ship');
    const shield = field.querySelector('.drift-shield');
    const stars = field.querySelector('.drift-stars');
    const lane = field.querySelector('.drift-lane');
    const traffic = field.querySelector('.drift-traffic');
    const feedback = field.querySelector('.drift-feedback');
    const overlay = dialog.querySelector('.drift-overlay');
    const start = overlay.querySelector('button');
    const pause = dialog.querySelector('.drift-pause');
    const steer = dialog.querySelectorAll('[data-steer]');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bestKey = 'yw-drift-best';
    let best = readScore(bestKey);
    let world = new Drift(Date.now()), raf, last, elapsed, pointer;
    let feedbackUntil = 0;

    function save() {
      if (world.score <= best) return;
      best = world.score;
      saveScore(bestKey, best);
    }

    function sprite(group, type, x) {
      const node = document.createElementNS(field.namespaceURI, 'use');
      node.setAttribute('href', '#drift-' + type);
      node.setAttribute('x', x);
      group.append(node);
      return node;
    }

    // Reuse the moving SVG groups until a whole row leaves the field.
    const groups = new Map();
    function draw() {
      for (const [row, group] of groups) {
        if (!world.rows.includes(row)) { group.remove(); groups.delete(row); }
      }
      for (const row of world.rows) {
        if (!groups.has(row)) {
          const group = document.createElementNS(field.namespaceURI, 'g');
          row.rocks.forEach(i => {
            const x = center(i);
            const rock = sprite(group, 'rock', x);
            rock.setAttribute('transform', 'rotate(' + (i * 73 + row.signal * 37) + ' ' + x + ' 0)');
          });
          sprite(group, 'diamond', center(row.signal));
          traffic.append(group);
          groups.set(row, group);
        }
        const group = groups.get(row);
        group.setAttribute('transform', 'translate(0 ' + row.y + ')');
        group.lastElementChild.setAttribute('visibility', row.collected ? 'hidden' : 'visible');
      }
      if (!reduced) stars.setAttribute('y', world.distance * 0.36 % 187 - 187);
      lane.setAttribute('x', world.lane * WIDTH / LANES);
      ship.setAttribute('transform', 'translate(' + world.x + ' ' + SHIP_Y + ')');
      ship.setAttribute('opacity', world.invulnerable ? 0.55 : 1);
      shield.setAttribute('visibility', world.charge === 3 ? 'visible' : 'hidden');
      if (world.distance >= feedbackUntil && feedback.textContent) feedback.textContent = '';
      stat('score', world.score);
      stat('best', Math.max(best, world.score));
      stat('hull', world.lives + '/3');
      stat('shield', world.charge === 3 ? 'ON' : world.charge + '/3');
    }

    function flash(text, color) {
      feedback.textContent = text;
      feedback.setAttribute('x', Math.min(WIDTH - 65, Math.max(65, world.x)));
      feedback.setAttribute('fill', color);
      feedbackUntil = world.distance + 110;
    }

    function show(title, body, action) {
      cancelAnimationFrame(raf);
      pointer = null;
      overlay.querySelector('h3').textContent = title;
      overlay.querySelector('p').textContent = body;
      start.textContent = action;
      overlay.hidden = false;
      steer.forEach(button => { button.disabled = true; });
      pause.disabled = world.state !== 'paused';
      pause.textContent = world.state === 'paused' ? 'Resume' : 'Pause';
      start.focus({ preventScroll: true });
    }

    function frame(time) {
      if (!dialog.open || world.state !== 'playing') return;
      if (last !== null) elapsed += Math.min(100, time - last);
      last = time;
      const { charge, lives, score, level } = world;
      while (elapsed >= 1000 / 120 && world.state === 'playing') {
        world.tick();
        elapsed -= 1000 / 120;
      }
      if (world.lives < lives) flash('Hull −1', '#ff967c');
      else if (world.charge < charge) flash('Blocked', '#90fff3');
      else if (world.charge === 3 && charge < 3) flash('Shield on', '#90fff3');
      else if (world.score - score >= 25) flash(world.streak + '×  +' + (world.score - score), '#90fff3');
      else if (world.level !== level) flash('Level ' + world.level, '#e1eaff');
      draw();
      if (world.state === 'lost') {
        save();
        show('Signal lost', world.score + ' points · ' + world.passed + ' rows cleared', 'Fly again');
      } else raf = requestAnimationFrame(frame);
    }

    function fly() {
      if (world.state === 'playing') return;
      if (world.state === 'lost') restart();
      else play();
    }

    function restart() {
      cancelAnimationFrame(raf);
      save();
      feedbackUntil = 0;
      pointer = null;
      world = new Drift(Date.now());
      play();
    }

    function play() {
      world.state = 'playing';
      last = null;
      elapsed = 0;
      overlay.hidden = true;
      pause.disabled = false;
      pause.textContent = 'Pause';
      steer.forEach(button => { button.disabled = false; });
      field.focus({ preventScroll: true });
      draw();
      raf = requestAnimationFrame(frame);
    }

    function suspend() {
      if (world.state !== 'playing') return;
      world.state = 'paused';
      save();
      show('Paused', 'Your flight is on hold.', 'Resume');
    }

    function toggle() {
      if (world.state === 'paused') fly();
      else suspend();
    }

    function aim(event) {
      const rect = field.getBoundingClientRect();
      world.steer(Math.floor((event.clientX - rect.left) / rect.width * LANES));
    }

    field.addEventListener('pointerdown', event => {
      if (world.state !== 'playing' || event.button !== 0) return;
      pointer = event.pointerId;
      field.setPointerCapture(pointer);
      aim(event);
    });
    field.addEventListener('pointermove', event => { if (pointer === event.pointerId) aim(event); });
    field.addEventListener('lostpointercapture', () => { pointer = null; });
    dialog.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(event.code)) {
        event.preventDefault();
        world.steer(world.lane + (['ArrowLeft', 'KeyA'].includes(event.code) ? -1 : 1));
      } else if (event.code === 'KeyP' || (event.code === 'Space' && event.target === field)) {
        event.preventDefault();
        if (!event.repeat) toggle();
      }
    });
    steer.forEach(button => button.addEventListener('click', () => world.steer(world.lane + Number(button.dataset.steer))));
    start.addEventListener('click', fly);
    pause.addEventListener('click', toggle);
    dialog.querySelector('.drift-restart').addEventListener('click', restart);
    const visibility = () => { if (document.hidden) suspend(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', suspend);
    draw();
    show('Catch the diamonds', 'Dodge red rocks. Collect three diamonds to block one hit.', 'Start flight');
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('blur', suspend);
      document.removeEventListener('visibilitychange', visibility);
      save();
    };
  }

  function playRelay(dialog, stat) {
    const grid = dialog.querySelector('.relay-grid');
    const note = dialog.querySelector('.arcade-note');
    const sizes = dialog.querySelectorAll('[data-size]');
    const undo = dialog.querySelector('.relay-undo');
    const hint = dialog.querySelector('.relay-hint');
    const next = dialog.querySelector('.relay-new');
    const solvedKey = 'yw-relay-solved';
    const directions = ['north', 'east', 'south', 'west'];
    const tip = 'Connect every tile to the battery. Tap to turn or use arrows and Space.';
    let solved = readScore(solvedKey), world, tiles, selected;

    function select(i) {
      tiles[selected].tabIndex = -1;
      selected = i;
      tiles[i].tabIndex = 0;
      tiles[i].focus({ preventScroll: true });
    }

    function draw() {
      tiles.forEach((tile, i) => {
        const ports = directions.filter((_, bit) => world.tiles[i] & (1 << bit));
        const lit = world.lit.has(i), source = i === world.source;
        tile.dataset.ports = ports.join(' ');
        tile.classList.toggle('is-lit', lit);
        tile.classList.toggle('is-end', ports.length === 1);
        tile.classList.remove('is-hint');
        tile.setAttribute('aria-disabled', source || ports.length === 4 || world.won);
        const position = 'Row ' + (Math.floor(i / world.size) + 1) + ', column ' + (i % world.size + 1);
        tile.setAttribute('aria-label', position + (source ? ', battery' : lit ? ', lit' : ', off') + ', ' + ports.join(' '));
      });
      stat('power', world.lit.size + '/' + tiles.length);
      stat('turns', world.history.length);
      stat('solved', solved);
      undo.disabled = world.won || !world.history.length;
      hint.disabled = world.won;
      next.classList.toggle('arcade-primary', world.won);
      next.textContent = world.won ? 'Play again' : 'New board';
      note.textContent = world.won ? 'Circuit complete in ' + world.history.length + ' turns!' : tip;
    }

    function turn(i) {
      select(i);
      if (world.won) return;
      if (i === world.source || world.tiles[i] === 15) {
        note.textContent = i === world.source ? 'The battery is fixed. Turn the wires around it.' : 'This junction already connects all four sides.';
        return;
      }
      const hinted = tiles[i].classList.contains('is-hint');
      world.turn(i);
      if (world.won) saveScore(solvedKey, ++solved);
      draw();
      if (world.won) next.focus({ preventScroll: true });
      else if (hinted && world.hint().index === i) showHint();
    }

    function newBoard(size) {
      world = new Relay(size, Date.now());
      grid.style.setProperty('--size', size);
      sizes.forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.size) === size));
      tiles = world.tiles.map((mask, i) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.tabIndex = -1;
        tile.className = 'relay-tile';
        const hub = document.createElement('span');
        if (i === world.source) {
          tile.classList.add('is-source');
          hub.textContent = 'ϟ';
        }
        tile.append(hub);
        tile.addEventListener('click', () => turn(i));
        return tile;
      });
      grid.replaceChildren(...tiles);
      draw();
      selected = 0;
      select(tiles.findIndex(tile => tile.getAttribute('aria-disabled') === 'false'));
    }

    grid.addEventListener('keydown', event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -world.size, ArrowDown: world.size }[event.key];
      if (!step) return;
      event.preventDefault();
      const i = selected + step;
      if (i < 0 || i >= tiles.length) return;
      if (Math.abs(step) === 1 && Math.floor(i / world.size) !== Math.floor(selected / world.size)) return;
      select(i);
    });
    undo.addEventListener('click', () => {
      const [i] = world.history[world.history.length - 1];
      world.undo();
      draw();
      select(i);
    });
    function showHint() {
      const { index, turns } = world.hint();
      tiles[index].classList.add('is-hint');
      note.textContent = 'Turn the marked tile ' + (turns === 1 ? 'once' : turns + ' times') + ' clockwise.';
      select(index);
    }
    hint.addEventListener('click', showHint);
    sizes.forEach(b => b.addEventListener('click', () => {
      if (Number(b.dataset.size) !== world.size) newBoard(Number(b.dataset.size));
    }));
    next.addEventListener('click', () => newBoard(world.size));
    newBoard(4);
  }

  window.openDriftGame = () => openGame('drift', playDrift);
  window.openRelayGame = () => openGame('relay', playRelay);
})();
