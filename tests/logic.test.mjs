import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, generateCandidate, isLogicallySolvable, markAllMines, neighborsOf } from '../src/logic.js';

test('neighbor counts are correct', () => {
  const board = createBoard(3, 3, [0]);
  assert.equal(board.counts[1], 1);
  assert.equal(board.counts[4], 1);
  assert.equal(board.counts[8], 0);
});

test('first click and its neighbours are mine-free', () => {
  const rows = 9, cols = 9, first = 40;
  const board = generateCandidate(rows, cols, 10, first, () => 0.37);
  for (const idx of [first, ...neighborsOf(first, rows, cols)]) assert.equal(board.mines[idx], 0);
});

test('simple deterministic board is solvable', () => {
  const board = createBoard(3, 3, [0]);
  assert.equal(isLogicallySolvable(board, 8), true);
});

test('generator can find no-guess standard boards', () => {
  const configs = [
    [9, 9, 10],
    [16, 16, 40],
    [16, 30, 99]
  ];
  for (const [rows, cols, mines] of configs) {
    const first = Math.floor((rows * cols) / 2);
    let found = false;
    for (let attempt = 0; attempt < 500 && !found; attempt++) {
      const board = generateCandidate(rows, cols, mines, first);
      found = isLogicallySolvable(board, first);
    }
    assert.equal(found, true, `Expected a solvable ${cols}x${rows}/${mines} board`);
  }
});


test('marks every forced mine even after the first successful mark', () => {
  const attempted = [];
  const marked = new Set();
  const changed = markAllMines([4, 7, 9, 12], (index) => {
    attempted.push(index);
    if (marked.has(index)) return false;
    marked.add(index);
    return true;
  });

  assert.equal(changed, true);
  assert.deepEqual(attempted, [4, 7, 9, 12]);
  assert.deepEqual([...marked], [4, 7, 9, 12]);
});

test('board clue values match all adjacent mines on edges and interior cells', () => {
  const rows = 5;
  const cols = 6;
  const mineIndexes = [0, 2, 7, 8, 14, 17, 23, 29];
  const board = createBoard(rows, cols, mineIndexes);
  const mineSet = new Set(mineIndexes);

  for (let index = 0; index < rows * cols; index += 1) {
    if (mineSet.has(index)) {
      assert.equal(board.counts[index], 0, `Mine cell ${index} must not display a clue`);
      continue;
    }
    const expected = neighborsOf(index, rows, cols).filter((neighbor) => mineSet.has(neighbor)).length;
    assert.equal(board.counts[index], expected, `Incorrect clue at row ${Math.floor(index / cols)}, column ${index % cols}`);
  }
});


test('generated candidate clues match the actual neighbouring mines', () => {
  const configs = [
    [9, 9, 10],
    [16, 16, 40],
    [16, 30, 99]
  ];
  const seededRng = (seed) => {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  };

  for (const [rows, cols, mineCount] of configs) {
    for (let seed = 1; seed <= 5; seed += 1) {
      const firstIndex = Math.floor((rows * cols) / 2);
      const board = generateCandidate(rows, cols, mineCount, firstIndex, seededRng(seed));
      const mines = new Set(Array.from(board.mines, (value, index) => value ? index : -1).filter((index) => index >= 0));
      assert.equal(mines.size, mineCount);

      for (let index = 0; index < rows * cols; index += 1) {
        if (mines.has(index)) continue;
        const expected = neighborsOf(index, rows, cols).filter((neighbor) => mines.has(neighbor)).length;
        assert.equal(board.counts[index], expected, `Incorrect clue for ${cols}x${rows} board at index ${index}`);
      }
    }
  }
});
