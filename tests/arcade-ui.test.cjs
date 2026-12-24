/* Load the built terminal in script order. Mock only browser APIs absent from jsdom. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const build = process.env.SITE_BUILD_DIR || path.join(__dirname, '..', '_site');

function boot(t, query = '') {
  const dom = new JSDOM(fs.readFileSync(path.join(build, 'terminal/index.html'), 'utf8'), {
    url: 'http://localhost/terminal/' + query, runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document;
  t.after(() => w.close());
  const $ = selector => d.querySelector(selector);
  let frame, time = 0;
  w.Date.now = () => 65436 + time;
  w.matchMedia = () => ({ matches: false });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.requestAnimationFrame = fn => { assert(!frame, 'only one animation loop'); frame = fn; return 1; };
  w.cancelAnimationFrame = () => { frame = null; };
  for (const script of d.querySelectorAll('script[src]')) {
    w.eval(fs.readFileSync(path.join(build, new URL(script.src).pathname), 'utf8'));
  }
  const input = $('#command-input');
  function run(value) {
    input.focus();
    input.value = value;
    $('#command-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  }
  function key(target, code) {
    target.dispatchEvent(new w.KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
  }
  function step(count) {
    while (count-- && frame) {
      const render = frame;
      frame = null;
      render(time += 50);
    }
  }
  return { w, d, $, input, run, key, step, running: () => !!frame, tick: () => new Promise(r => w.setTimeout(r, 10)) };
}

test('all games opens a four-game picker from the empty prompt and supports help, files and completion', t => {
  const { $, d, input, run, key } = boot(t);
  assert.equal($('dialog'), null);
  $('#home-actions [data-command="games"]').click();
  assert.deepEqual([...d.querySelectorAll('.arcade-list button')].map(b => b.dataset.command), ['drift', 'relay', 'snake', 'tank']);
  for (const name of ['drift', 'relay']) {
    input.value = name.slice(0, 3);
    key(input, 'Tab');
    assert.equal(input.value, name);
    run('man ' + name);
    assert.match($('#transcript').lastElementChild.textContent, /Escape exits/);
    run('cat ~/games/' + name + '.txt');
    assert.equal($('#transcript').lastElementChild.querySelector('button').dataset.command, name);
  }
  run('clear');
  assert.equal($('#home-actions').hidden, false);
});

test('Drift starts from the picker, responds to keys, taps and drags, pauses and releases focus and frames', async t => {
  const { w, $, d, input, key, run, running, step, tick } = boot(t);
  run('games');
  $('.arcade-list [data-command="drift"]').click();
  await tick();
  const field = $('.drift-field'), ship = $('.drift-ship');
  const x = () => Number(ship.getAttribute('transform').split(/[ (]/)[1]);
  assert.equal(running(), false);
  $('.drift-overlay button').click();
  assert.equal(d.activeElement, field);
  key(field, 'ArrowLeft');
  step(5);
  assert.equal(x(), 126);
  $('[data-steer="1"]').click();
  step(4);
  assert.equal(x(), 210);
  field.setPointerCapture = () => {};
  field.getBoundingClientRect = () => ({ left: 15, width: 300 });
  field.dispatchEvent(new w.MouseEvent('pointerdown', { clientX: 310 }));
  step(6);
  assert.equal(x(), 378);
  field.dispatchEvent(new w.MouseEvent('pointermove', { clientX: 12 }));
  step(12);
  assert.equal(x(), 42);
  w.dispatchEvent(new w.Event('blur'));
  assert.equal(running(), false);
  assert.equal($('.drift-overlay h3').textContent, 'Paused');
  key(d.activeElement, 'KeyP');
  assert(running());
  $('.drift-restart').click();
  assert.equal(x(), 210);
  $('.drift-dialog').dispatchEvent(new w.Event('cancel', { cancelable: true }));
  assert.equal(running(), false);
  assert.equal($('.drift-dialog'), null);
  assert.equal(d.activeElement, input);
  assert(!d.body.classList.contains('arcade-open'));
});

test('Drift deep link, collision loss, best score, and clean replay', async t => {
  const { w, $, step, tick, running } = boot(t, '?play=drift');
  await tick();
  $('.drift-overlay button').click();
  step(1600);
  assert.equal(running(), false);
  assert.equal($('.drift-overlay h3').textContent, 'Signal lost');
  const best = w.localStorage.getItem('yw-drift-best');
  assert(Number(best) > 0);
  $('.drift-overlay button').click();
  assert.equal($('[data-stat="score"]').textContent, '0');
  assert.equal($('.drift-feedback').textContent, '');
  assert.equal($('[data-stat="best"]').textContent, best);
  $('.arcade-exit').click();
  assert(!running());
});

test('Relay supports keyboard navigation, undo, hints, a full win and board changes', async t => {
  const { w, d, $, key, tick } = boot(t, '?play=relay');
  await tick();
  const tiles = () => [...d.querySelectorAll('.relay-tile')];
  const ports = () => tiles().map(tile => tile.dataset.ports);
  const initial = ports();
  assert.equal(initial.length, 16);
  key(d.activeElement, 'ArrowRight');
  assert.equal(d.activeElement, tiles()[1]);
  tiles()[0].click();
  assert.notDeepEqual(ports(), initial);
  $('.relay-undo').click();
  assert.deepEqual(ports(), initial);
  $('.is-source').click();
  assert.equal($('[data-stat="turns"]').textContent, '0');
  for (let i = 0; i < 48 && !$('.relay-hint').disabled; i++) {
    $('.relay-hint').click();
    assert.equal(d.activeElement, $('.is-hint'));
    d.activeElement.click();
  }
  assert.equal($('[data-stat="power"]').textContent, '16/16');
  assert.match($('#relay-keys').textContent, /Circuit complete/);
  assert.equal(w.localStorage.getItem('yw-relay-solved'), '1');
  assert.equal(d.activeElement, $('.relay-new'));
  $('.relay-new').click();
  assert.equal($('[data-stat="turns"]').textContent, '0');
  for (const size of [5, 6]) {
    $('[data-size="' + size + '"]').click();
    assert.equal(tiles().length, size * size);
    assert.equal($('[data-stat="solved"]').textContent, '1');
  }
  $('.arcade-exit').click();
  assert.equal($('dialog'), null);
});

test('the game URL only selects known commands and the picker also works without storage', async t => {
  const bad = boot(t, '?play=relay%20%7C%20head');
  assert.equal(bad.$('#transcript').children.length, 0);
  const { w, $, tick } = boot(t, '?play=games');
  Object.defineProperty(w, 'localStorage', { get() { throw new Error('storage unavailable'); } });
  $('.arcade-list [data-command="relay"]').click();
  await tick();
  assert($('.relay-dialog').open);
  $('.arcade-exit').click();
  $('.arcade-list [data-command="drift"]').click();
  await tick();
  assert($('.drift-dialog').open);
});
