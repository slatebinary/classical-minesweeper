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
  `);
  const el = (id) => document.querySelector('#' + id);
  const advance = (delta) => {
    time += delta;
    for (const [id, timer] of timers) {
      if (timer.at <= time) { timers.delete(id); timer.callback(); }
    }
  };
  const dialog = el('precision-confirm-dialog');
  const confirm = el('precision-confirm-action');
  const cancel = el('precision-cancel-action');
  const reveal = el('precision-reveal');
  const flag = el('precision-flag');
  return { run, el, advance, dialog, confirm, cancel, reveal, flag, document };
}

test('precision confirmation shows the selected corner tile and cancels without opening it', () => {
  const { run, el, dialog, confirm, cancel, reveal, advance } = setup();
  reveal.click();
  assert.equal(dialog.open, true);
  assert.equal(confirm.textContent, 'Reveal tile');
  assert.match(el('precision-confirm-description').textContent, /Row 1 · Column 1 · Covered/);
  const preview = el('precision-confirm-grid').children;
  assert.equal(preview.length, 9);
  assert.equal(preview.filter((cell) => cell.className.includes('preview-blank')).length, 5);
  assert.match(preview[4].className, /preview-selected/);
  assert.equal(cancel.focused, true);
  // Even calling the handler directly cannot bypass the initial delay.
  run('commitPrecisionConfirmation()');
  assert.equal(run('revealed[0]'), 0);
  assert.equal(confirm.disabled, true);
  advance(400);
  cancel.click();
  assert.equal(dialog.open, false);
  assert.equal(run('revealed[0]'), 0);
  reveal.click();
  advance(400);
  confirm.click();
  assert.equal(run('revealed[0]'), 1);
  assert.equal(dialog.open, false);
});

test('each step of the flag, question mark, clear cycle requires confirmation', () => {
  const { run, flag, confirm, advance, dialog } = setup();
  for (const [before, after, label, count] of [
    [0, 1, 'Place flag', 1],
    [1, 2, 'Change to question mark', 0],
    [2, 0, 'Clear question mark', 0]
  ]) {
    flag.click();
    assert.equal(dialog.open, true);
    assert.equal(confirm.textContent, label);
    assert.equal(run('marks[0]'), before);
    advance(400);
    confirm.click();
    assert.equal(run('marks[0]'), after);
    assert.equal(run('flagCount'), count);
    assert.equal(dialog.open, false);
    confirm.click();
    assert.equal(run('marks[0]'), after);
  }
});

test('a stale selection, board generation, mode or mark cannot be committed', () => {
  for (const change of ['selectPrecisionCell(1)', 'generationRequest++', "touchControlMode = 'direct'", 'marks[0] = 2', "status = 'lost'"]) {
    const { run, flag, confirm, advance, dialog } = setup();
    flag.click();
    advance(400);
    run(change);
    confirm.click();
    assert.equal(dialog.open, false);
    assert.notEqual(run('marks[0]'), 1);
    assert.equal(run('marks[1]'), 0);
  }
});

test('ineligible actions are refused and a valid chord is confirmed separately', () => {
  const { run, reveal, flag, advance, confirm, dialog } = setup();
  run('marks[0] = 1');
  reveal.click();
  assert.equal(dialog.open, false);
  run("marks[0] = 0; revealed[0] = 1; status = 'playing'; board = { counts: new Uint8Array(81) }; board.counts[0] = 1;");
  flag.click();
  reveal.click();
  assert.equal(dialog.open, false);
  run('marks[9] = 1');
  reveal.click();
  assert.equal(dialog.open, true);
  assert.equal(confirm.textContent, 'Reveal neighbours');
  assert.equal(run('revealed[1]'), 0);
  advance(400);
  confirm.click();
  assert.equal(run('revealed[1]'), 1);
});

test('closing via Escape or backgrounding cancels any pending action', () => {
  const { run, document, flag, advance, confirm, dialog } = setup();
  flag.click();
  dialog.events.cancel({ preventDefault() {} });
  advance(400);
  confirm.click();
  assert.equal(run('marks[0]'), 0);
  flag.click();
  document.visibilityState = 'hidden';
  document.events.visibilitychange();
  advance(400);
  confirm.click();
  assert.equal(dialog.open, false);
  assert.equal(run('marks[0]'), 0);
});
