import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Exercise the real app's confirmation handlers without browser dependencies.
// A minimal DOM double records the displayed preview, focus and button state.
const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '')
  .split("document.querySelector('#app-version').textContent =")[0];

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this.events = {};
    this.disabled = false;
    this.open = false;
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
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() { this.focused = true; }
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
    revealCell = (index) => { revealed[index] = 1; };
    chord = (index) => { revealed[index + 1] = 1; };
    updatePrecisionSelection = () => {};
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
  const dialog = el('precision-confirm-dialog');
  const reveal = el('precision-confirm-reveal');
  const flag = el('precision-confirm-flag');
  const cancel = el('precision-cancel-action');
  const actions = el('precision-actions-button');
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
  return { run, el, advance, dialog, reveal, flag, cancel, actions, document, pointer, tap, clickTile };
}

test('one tile tap opens both eligible actions and a magnified corner preview', () => {
  const { run, el, dialog, reveal, flag, cancel, tap, advance } = setup();
  tap(0);
  assert.equal(dialog.open, true);
  assert.equal(reveal.textContent, 'Reveal tile');
  assert.equal(flag.textContent, 'Flag as mine');
  assert.match(el('precision-confirm-description').textContent, /Row 1 · Column 1 · Covered/);
  const preview = el('precision-confirm-grid').children;
  assert.equal(preview.length, 9);
  assert.equal(preview.filter((cell) => cell.className.includes('preview-blank')).length, 5);
  assert.match(preview[4].className, /preview-selected/);
  assert.equal(cancel.focused, true);
  // Even calling the handlers directly cannot bypass the initial delay.
  run("commitPrecisionConfirmation('reveal'); commitPrecisionConfirmation('flag')");
  assert.equal(run('revealed[0]'), 0);
  assert.equal(run('marks[0]'), 0);
  assert.equal(reveal.disabled, true);
  assert.equal(flag.disabled, true);
  advance(400);
  assert.equal(reveal.disabled, false);
  assert.equal(flag.disabled, false);
  cancel.click();
  assert.equal(dialog.open, false);
  assert.equal(run('revealed[0]'), 0);
  tap(0);
  advance(400);
  reveal.click();
  assert.equal(run('revealed[0]'), 1);
  assert.equal(dialog.open, false);
});

test('each step of the flag, question mark, clear cycle is chosen inside the tap popup', () => {
  const { run, flag, reveal, tap, advance, dialog } = setup();
  for (const [before, after, label, count] of [
    [0, 1, 'Flag as mine', 1],
    [1, 2, 'Change to question mark', 0],
    [2, 0, 'Clear question mark', 0]
  ]) {
    tap(0);
    assert.equal(dialog.open, true);
    assert.equal(flag.textContent, label);
    assert.equal(run('marks[0]'), before);
    advance(400);
    assert.equal(reveal.disabled, before === 1);
    flag.click();
    assert.equal(run('marks[0]'), after);
    assert.equal(run('flagCount'), count);
    assert.equal(dialog.open, false);
    flag.click();
    assert.equal(run('marks[0]'), after);
  }
});

test('a stale selection, board generation, mode or mark cannot be committed', () => {
  for (const change of ['selectPrecisionCell(1)', 'generationRequest++', "touchControlMode = 'direct'", 'marks[0] = 2', "status = 'lost'"]) {
    const { run, tap, flag, advance, dialog } = setup();
    tap(0);
    advance(400);
    run(change);
    flag.click();
    assert.equal(dialog.open, false);
    assert.notEqual(run('marks[0]'), 1);
    assert.equal(run('marks[1]'), 0);
  }
});

test('ineligible actions are disabled and a valid chord is confirmed separately', () => {
  const { run, reveal, flag, tap, advance, dialog, cancel } = setup();
  run('marks[0] = 1');
  tap(0);
  assert.equal(dialog.open, true);
  advance(400);
  assert.equal(reveal.disabled, true);
  assert.equal(flag.disabled, false);
  cancel.click();
  run("marks[0] = 0; revealed[0] = 1; status = 'playing'; board = { counts: new Uint8Array(81) }; board.counts[0] = 1;");
  tap(0);
  assert.equal(dialog.open, false);
  run('marks[9] = 1');
  tap(0);
  assert.equal(dialog.open, true);
  assert.equal(reveal.textContent, 'Reveal neighbours');
  assert.equal(run('revealed[1]'), 0);
  advance(400);
  assert.equal(flag.disabled, true);
  reveal.click();
  assert.equal(run('revealed[1]'), 1);
});

test('closing via Escape or backgrounding cancels any pending action', () => {
  const { run, document, flag, tap, advance, dialog } = setup();
  tap(0);
  dialog.events.cancel({ preventDefault() {} });
  advance(400);
  flag.click();
  assert.equal(run('marks[0]'), 0);
  tap(0);
  document.visibilityState = 'hidden';
  document.events.visibilitychange();
  advance(400);
  flag.click();
  assert.equal(dialog.open, false);
  assert.equal(run('marks[0]'), 0);
});

test('dragging moves the crosshair but never opens the action popup', () => {
  const { run, pointer, clickTile, dialog, actions, document, el, cancel } = setup();
  document.elementFromPoint = () => run('cells[2]');
  pointer('pointerdown', 0);
  pointer('pointermove', 2, { clientX: 40 });
  pointer('pointerup', 2, { clientX: 40 });
  assert.equal(run('precisionSelectedIndex'), 2);
  assert.equal(dialog.open, false);
  clickTile(2); // a synthetic trailing click must be ignored
  assert.equal(dialog.open, false);
  actions.click();
  assert.equal(dialog.open, true);
  assert.match(el('precision-confirm-description').textContent, /Row 1 · Column 3/);
  cancel.click();
});

test('a two-finger pinch and a cancelled pointer never open the popup', () => {
  const { pointer, clickTile, dialog, run } = setup();
  pointer('pointerdown', 0);
  pointer('pointerdown', 1, { pointerId: 2, clientX: 35 });
  pointer('pointermove', 1, { pointerId: 2, clientX: 65 });
  assert.ok(run('precisionZoom') > 1);
  pointer('pointerup', 1, { pointerId: 2, clientX: 65 });
  pointer('pointerup', 0);
  clickTile(0);
  assert.equal(dialog.open, false);
  pointer('pointerdown', 0);
  pointer('pointercancel', 0);
  pointer('lostpointercapture', 0);
  clickTile(0);
  assert.equal(dialog.open, false);
});

test('small tap movement stays on the original tile; mouse, assistive click and arrow workflow also open chooser', () => {
  const { run, pointer, clickTile, dialog, cancel, el, actions } = setup();
  pointer('pointerdown', 0);
  pointer('pointermove', 1, { clientX: 15 });
  pointer('pointerup', 1, { clientX: 15 });
  assert.equal(run('precisionSelectedIndex'), 0);
  assert.equal(dialog.open, true);
  cancel.click();
  pointer('pointerdown', 3, { pointerType: 'mouse' });
  pointer('pointerup', 3, { pointerType: 'mouse' });
  assert.match(el('precision-confirm-description').textContent, /Column 4/);
  cancel.click();
  clickTile(4, 0); // accessibility click without a pointer event
  assert.equal(dialog.open, true);
  assert.match(el('precision-confirm-description').textContent, /Column 5/);
  cancel.click();
  run('movePrecisionSelection(1, 0)');
  assert.equal(dialog.open, false);
  actions.click();
  assert.match(el('precision-confirm-description').textContent, /Row 2 · Column 5/);
  cancel.click();
});

test('Direct mode click still reveals immediately without the popup', () => {
  const { run, clickTile, dialog } = setup();
  run("touchControlMode = 'direct'");
  clickTile(0);
  assert.equal(run('revealed[0]'), 1);
  assert.equal(dialog.open, false);
});
