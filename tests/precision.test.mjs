import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Exercise the real app's selection and inline action handlers without browser dependencies.
// A minimal DOM double records the live preview and button state.
const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '')
  .split("document.querySelector('#app-version').textContent =")[0];

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this.events = {};
    this.disabled = false;
    this.className = 'cell';
    this.textContent = '';
    this.dataset = {};
    this.classList = {
      contains: (name) => this.className.split(' ').includes(name),
      add: (...names) => { this.className = [...new Set([...this.className.split(' '), ...names])].join(' '); },
      remove: (...names) => { this.className = this.className.split(' ').filter((name) => !names.includes(name)).join(' '); }
    };
  }
  addEventListener(name, callback) { this.events[name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  appendChild(element) { this.children.push(element); }
  replaceChildren() { this.children = []; }
  cloneNode() {
    const clone = new Element();
    clone.className = this.className;
    clone.textContent = this.textContent;
    clone.attributes = { ...this.attributes };
    return clone;
  }
  click() { if (!this.disabled) this.events.click?.(); }
  closest(selector) { return selector === '.cell' ? this : null; }
  contains() { return true; }
  getBoundingClientRect() { return { left: 0, top: 0 }; }
}

function setup() {
  const elements = new Map();
  const document = new Element();
  document.querySelector = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  };
  document.querySelectorAll = () => [];
  document.createElement = () => new Element();
  let time = 0;
  let nextTimer = 0;
  const timers = new Map();
  const context = vm.createContext({
    document,
    window: new Element(),
    navigator: { userAgent: 'test' },
    localStorage: { getItem: () => null, setItem() {} },
    performance: { now: () => time },
    setTimeout: (callback, delay) => {
      timers.set(++nextTimer, { callback, at: time + delay });
      return nextTimer;
    },
    clearTimeout: (id) => timers.delete(id),
    console
  });
  const run = (code) => vm.runInContext(code, context);
  run(source);
  run(`
    touchControlMode = 'precision';
    precisionSelectedIndex = 0;
    cells = Array.from({ length: 81 }, (_, index) => {
      const cell = document.createElement('div');
      cell.dataset.index = String(index);
      return cell;
    });
    marks = new Uint8Array(81);
    revealed = new Uint8Array(81);
    updateCounter = () => {};
    playFlagSound = () => {};
    tactile = () => {};
    // Board generation is covered by the existing logic tests. Keep the
    // side-effect observable here without generating a random board.
    revealCell = (index) => {
      revealed[index] = 1;
      marks[index] = 0;
      cells[index].className = 'cell revealed';
    };
    chord = (index) => { revealed[index + 1] = 1; };
    updatePrecisionSelection(false);
    ensurePrecisionSelectionVisible = () => {};
    applyPrecisionTransform = () => {};
    ensureAudio = () => {};
  `);
  const el = (id) => document.querySelector('#' + id);
  const advance = (delta) => {
    time += delta;
    for (const [id, timer] of timers) {
      if (timer.at <= time) { timers.delete(id); timer.callback(); }
    }
  };
  const reveal = el('precision-reveal');
  const flag = el('precision-flag');
  const board = el('board');
  const cell = (index) => run(`cells[${index}]`);
  const pointer = (kind, index, opts = {}) => board.events[kind]({
    target: cell(index), button: 0, pointerType: 'touch',
    pointerId: 1, clientX: 10, clientY: 10, preventDefault() {},
    ...opts
  });
  const tap = (index, opts = {}) => {
    pointer('pointerdown', index, opts);
    pointer('pointerup', index, opts);
  };
  const clickTile = (index, detail = 1) => board.events.click({
    target: cell(index), detail, preventDefault() {}
  });
  const key = (index, key, repeat = false) => board.events.keydown({
    target: cell(index), key, repeat, preventDefault() {}
  });
  return { run, el, advance, reveal, flag, document, pointer, tap, clickTile, key };
}

test('Precision actions are inline, with no popup or launcher', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="precision-reveal"/);
  assert.match(html, /id="precision-flag"/);
  assert.doesNotMatch(html, /id="precision-confirm-dialog"|id="precision-actions-button"/);
  const { run, el, reveal, flag, tap } = setup();
  tap(0);
  assert.equal(reveal.textContent, 'Reveal tile');
  assert.equal(flag.textContent, 'Flag as mine');
  assert.equal(reveal.disabled, false);
  assert.equal(flag.disabled, false);
  assert.match(el('precision-selection-status').textContent, /Row 1 · Column 1 · Covered/);
  const preview = el('precision-preview-grid').children;
  assert.equal(preview.length, 9);
  assert.equal(preview.filter((cell) => cell.className.includes('preview-blank')).length, 5);
  assert.match(preview[4].className, /preview-selected/);
  assert.equal(run('revealed[0]'), 0);
  assert.equal(run('marks[0]'), 0);
  reveal.click();
  assert.equal(run('revealed[0]'), 1);
  assert.equal(flag.disabled, true);
});

test('each inline flag press cycles to the next mark and refreshes the preview', () => {
  const { run, flag, reveal, tap, el } = setup();
  tap(0);
  for (const [before, after, label, count, state] of [
    [0, 1, 'Flag as mine', 1, 'Flagged'],
    [1, 2, 'Change to question mark', 0, 'Question mark'],
    [2, 0, 'Clear question mark', 0, 'Covered']
  ]) {
    assert.equal(flag.textContent, label);
    assert.equal(run('marks[0]'), before);
    assert.equal(reveal.disabled, before === 1);
    flag.click();
    assert.equal(run('marks[0]'), after);
    assert.equal(run('flagCount'), count);
    assert.match(el('precision-selection-status').textContent, new RegExp(state));
    const selected = el('precision-preview-grid').children[4].className;
    assert.equal(selected.split(' ').includes('flag'), after === 1);
    assert.equal(selected.split(' ').includes('question'), after === 2);
  }
  assert.equal(flag.textContent, 'Flag as mine');
});

test('actions always apply to the currently selected tile after tap or arrow movement', () => {
  const { run, tap, flag, reveal, el } = setup();
  tap(5);
  run('movePrecisionSelection(1, 0)');
  assert.match(el('precision-selection-status').textContent, /Row 2 · Column 6/);
  flag.click();
  assert.equal(run('marks[14]'), 1);
  assert.equal(run('marks[5]'), 0);
  tap(15);
  reveal.click();
  assert.equal(run('revealed[15]'), 1);
  assert.equal(run('revealed[14]'), 0);
});

test('actions revalidate eligibility at activation, including stale events and generation', () => {
  const { run, reveal, flag, tap } = setup();
  tap(0);
  run('marks[0] = 1');
  reveal.events.click();
  assert.equal(run('revealed[0]'), 0);
  for (const status of ['generating', 'lost', 'won']) {
    run(`status = '${status}'; updatePrecisionControls()`);
    assert.equal(reveal.disabled, true);
    assert.equal(flag.disabled, true);
    reveal.events.click();
    flag.events.click();
    assert.equal(run('marks[0]'), 1);
    assert.equal(run('revealed[0]'), 0);
  }
  run("status = 'ready'; touchControlMode = 'direct'");
  flag.events.click();
  assert.equal(run('marks[0]'), 1);
});

test('ineligible actions are disabled and eligible numbers offer Reveal neighbours', () => {
  const { run, reveal, flag, tap } = setup();
  run("revealed[0] = 1; status = 'playing'; board = { counts: new Uint8Array(81) }; board.counts[0] = 1;");
  tap(0);
  assert.equal(reveal.disabled, true);
  assert.equal(flag.disabled, true);
  run('marks[9] = 1; updatePrecisionControls()');
  assert.equal(reveal.disabled, false);
  assert.equal(reveal.textContent, 'Reveal neighbours');
  assert.equal(run('revealed[1]'), 0);
  reveal.click();
  assert.equal(run('revealed[1]'), 1);
});

test('dragging moves the crosshair without taking any action; controls are disabled during the gesture', () => {
  const { run, pointer, clickTile, flag, reveal, document, el } = setup();
  document.elementFromPoint = () => run('cells[2]');
  pointer('pointerdown', 0);
  assert.equal(flag.disabled, true);
  assert.equal(reveal.disabled, true);
  flag.events.click();
  reveal.events.click();
  pointer('pointermove', 2, { clientX: 40 });
  pointer('pointerup', 2, { clientX: 40 });
  assert.equal(run('precisionSelectedIndex'), 2);
  assert.equal(flag.disabled, false);
  assert.equal(reveal.disabled, false);
  clickTile(0); // a synthetic trailing click must be ignored
  assert.match(el('precision-selection-status').textContent, /Row 1 · Column 3/);
  assert.equal(run('marks[0]'), 0);
  assert.equal(run('revealed[0]'), 0);
  flag.click();
  assert.equal(run('marks[2]'), 1);
});

test('two-finger pinch and pointer cancellation preserve the game and restore action controls', () => {
  const { pointer, clickTile, run, reveal, flag } = setup();
  pointer('pointerdown', 0);
  pointer('pointerdown', 1, { pointerId: 2, clientX: 35 });
  pointer('pointermove', 1, { pointerId: 2, clientX: 65 });
  assert.ok(run('precisionZoom') > 1);
  pointer('pointerup', 1, { pointerId: 2, clientX: 65 });
  assert.equal(flag.disabled, true);
  pointer('pointerup', 0);
  clickTile(0);
  assert.equal(flag.disabled, false);
  assert.equal(reveal.disabled, false);
  pointer('pointerdown', 0);
  pointer('pointercancel', 0);
  pointer('lostpointercapture', 0);
  clickTile(0);
  assert.equal(flag.disabled, false);
  assert.equal(run('marks.every(mark => mark === 0)'), true);
  assert.equal(run('revealed.every(value => value === 0)'), true);
});

test('small tap movement, mouse, assistive-technology click and keyboard retain precision selection', () => {
  const { run, pointer, clickTile, el, key } = setup();
  pointer('pointerdown', 0);
  pointer('pointermove', 1, { clientX: 15 });
  pointer('pointerup', 1, { clientX: 15 });
  assert.equal(run('precisionSelectedIndex'), 0);
  pointer('pointerdown', 3, { pointerType: 'mouse' });
  pointer('pointerup', 3, { pointerType: 'mouse' });
  assert.match(el('precision-selection-status').textContent, /Column 4/);
  clickTile(4, 0);
  assert.match(el('precision-selection-status').textContent, /Column 5/);
  key(4, 'ArrowDown');
  assert.match(el('precision-selection-status').textContent, /Row 2 · Column 5/);
  assert.equal(run('marks[13]'), 0);
  key(13, 'f');
  assert.equal(run('marks[13]'), 1);
  key(13, 'f', true);
  assert.equal(run('marks[13]'), 1);
  assert.equal(run('revealed.every(value => value === 0)'), true);
});

test('Direct mode still reveals immediately and ignores Precision-only action controls', () => {
  const { run, clickTile, flag } = setup();
  run("touchControlMode = 'direct'");
  clickTile(0);
  assert.equal(run('revealed[0]'), 1);
  flag.events.click();
  assert.equal(run('marks[0]'), 0);
});

test('Precision window width depends only on board and viewport dimensions', () => {
  const { run, tap, flag, reveal } = setup();
  // iPhone SE, XS and a wider desktop board; include window and shell chrome.
  const cases = [
    [320, 24, 234, 26, 296],
    [375, 24, 234, 26, 336],
    [414, 24, 365, 26, 390],
    [1024, 24, 720, 26, 746]
  ];
  for (const [viewport, shell, board, chrome, expected] of cases) {
    assert.equal(run(`precisionWindowWidth(${viewport}, ${shell}, ${board}, ${chrome})`), expected);
  }
  tap(0);
  const baseline = run('precisionWindowWidth(375, 24, 234, 26)');
  flag.click();
  flag.click();
  flag.click();
  tap(80);
  reveal.click();
  assert.equal(run('precisionWindowWidth(375, 24, 234, 26)'), baseline);
});

test('3×3 preview makes all four edges and corners non-tile areas', () => {
  const { tap, el } = setup();
  const lookup = [
    [0, [0, 1, 2, 3, 6]],
    [8, [0, 1, 2, 5, 8]],
    [72, [0, 3, 6, 7, 8]],
    [80, [2, 5, 6, 7, 8]],
    [4, [0, 1, 2]],
    [36, [0, 3, 6]],
    [44, [2, 5, 8]],
    [76, [6, 7, 8]],
    [40, []]
  ];
  for (const [index, expected] of lookup) {
    tap(index);
    const preview = el('precision-preview-grid').children;
    assert.equal(preview.length, 9);
    const blanks = preview.flatMap((cell, slot) => cell.classList.contains('preview-blank') ? [slot] : []);
    assert.deepEqual(blanks, expected);
    for (const slot of blanks) assert.equal(preview[slot].classList.contains('cell'), false);
    assert.ok(preview[4].classList.contains('preview-selected'));
  }
});

test('all four direction buttons use accessible labels and the shared geometric arrow', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  for (const direction of ['up', 'right', 'down', 'left']) {
    assert.match(html, new RegExp(`data-precision-move="${direction}" aria-label="Move crosshair ${direction}"></button>`));
  }
  assert.match(css, /\.precision-nav button::before\s*\{[^}]*width: 22px;[^}]*height: 22px;[^}]*clip-path: polygon/);
  for (const [direction, rotation] of [['right', 90], ['down', 180], ['left', 270]]) {
    assert.ok(css.includes(`[data-precision-move="${direction}"]::before { transform: rotate(${rotation}deg); }`));
  }
});
