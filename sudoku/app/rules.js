// The rules of sudoku: making puzzles, checking them and working out hints.
// Nothing in here touches the page. A grid is 81 numbers, row by row, with 0 for an empty square.
const Rules = (() => {
const ALL = 511; // nine bits, one for each number from 1 to 9
const bit = (n) => 1 << (n - 1);
const count = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
const numbers = (m) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => m & bit(n));
const rowOf = (i) => Math.floor(i / 9);
const colOf = (i) => i % 9;
const boxOf = (i) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const squares = Array.from({ length: 81 }, (_, i) => i);
const units = [
  ...nine.map((b) => ({ kind: 'box', cells: squares.filter((i) => boxOf(i) === b) })),
  ...nine.map((r) => ({ kind: 'row', cells: squares.filter((i) => rowOf(i) === r) })),
  ...nine.map((c) => ({ kind: 'column', cells: squares.filter((i) => colOf(i) === c) })),
];
const peers = squares.map((i) => squares.filter((j) => j !== i && (rowOf(i) === rowOf(j) || colOf(i) === colOf(j) || boxOf(i) === boxOf(j))));

// For each empty square, the numbers that aren't already in its row, column or box.
const options = (g) => g.map((n, i) => (n ? 0 : peers[i].reduce((m, j) => (g[j] ? m & ~bit(g[j]) : m), ALL)));

const shuffled = (list, random) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = random() % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Fills the grid by trial, and stops once it has found `limit` answers. With limit 2 it tells
// whether a puzzle has exactly one answer. `order` mixes up the numbers when making a new grid.
function answers(grid, limit, order) {
  const g = grid.slice();
  const row = Array(9).fill(ALL), col = Array(9).fill(ALL), box = Array(9).fill(ALL);
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue;
    const b = bit(g[i]);
    if (!(row[rowOf(i)] & col[colOf(i)] & box[boxOf(i)] & b)) return [];
    row[rowOf(i)] ^= b; col[colOf(i)] ^= b; box[boxOf(i)] ^= b;
  }
  const found = [];
  (function fill() {
    let at = -1, fewest = 10, can = 0;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = row[rowOf(i)] & col[colOf(i)] & box[boxOf(i)];
      const c = count(m);
      if (c < fewest) { at = i; fewest = c; can = m; if (c < 2) break; }
    }
    if (at < 0) { found.push(g.slice()); return; }
    for (const n of order ? order() : numbers(can)) {
      const b = bit(n);
      if (!(can & b)) continue;
      g[at] = n; row[rowOf(at)] ^= b; col[colOf(at)] ^= b; box[boxOf(at)] ^= b;
      fill();
      g[at] = 0; row[rowOf(at)] ^= b; col[colOf(at)] ^= b; box[boxOf(at)] ^= b;
      if (found.length >= limit) return;
    }
  })();
  return found;
}
const hasOneAnswer = (g) => answers(g, 2).length === 1;

// The easiest square that can be worked out straight away.
// level 1: a row, column or box has one place left for a number. level 2: a square has one number left.
function single(g, can, only) {
  const here = (i) => only === undefined || i === only;
  for (const u of units) {
    const empty = u.cells.filter((i) => !g[i]);
    if (empty.length === 1 && here(empty[0]) && can[empty[0]]) return { i: empty[0], n: numbers(can[empty[0]])[0], level: 1, why: 'last', unit: u.kind };
  }
  for (const u of units) {
    for (let n = 1; n <= 9; n++) {
      const spots = u.cells.filter((i) => can[i] & bit(n));
      if (spots.length === 1 && here(spots[0])) return { i: spots[0], n, level: 1, why: 'place', unit: u.kind };
    }
  }
  for (const i of squares) if (here(i) && !g[i] && count(can[i]) === 1) return { i, n: numbers(can[i])[0], level: 2, why: 'fits' };
  return null;
}

// Harder reasoning: squares that must hold certain numbers between them, which rules those numbers out elsewhere.
function* ruleOuts(g, can) {
  const cut = (cells, mask) => cells.filter((i) => can[i] & mask).map((i) => [i, mask]);
  for (const u of units) {
    for (let n = 1; n <= 9; n++) {
      const spots = u.cells.filter((i) => can[i] & bit(n));
      if (spots.length < 2 || spots.length > 3) continue;
      for (const v of units) {
        if (v === u || !spots.every((i) => v.cells.includes(i))) continue;
        const outs = cut(v.cells.filter((i) => !spots.includes(i)), bit(n));
        if (outs.length) yield { cells: spots, nums: [n], outs };
      }
    }
  }
  for (const u of units) {
    const empty = u.cells.filter((i) => !g[i]);
    for (let size = 2; size <= 3; size++) {
      for (const cells of choose(empty.filter((i) => count(can[i]) <= size), size)) {
        const mask = cells.reduce((m, i) => m | can[i], 0);
        if (count(mask) !== size) continue;
        const outs = cut(empty.filter((i) => !cells.includes(i)), mask);
        if (outs.length) yield { cells, nums: numbers(mask), outs };
      }
    }
    for (const pair of choose([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => empty.some((i) => can[i] & bit(n))), 2)) {
      const mask = bit(pair[0]) | bit(pair[1]);
      const cells = empty.filter((i) => can[i] & mask);
      if (cells.length !== 2) continue;
      const outs = cut(cells, ALL & ~mask);
      if (outs.length) yield { cells, nums: pair, outs };
    }
  }
}
function choose(list, size, from = 0) {
  if (!size) return [[]];
  const all = [];
  for (let k = from; k <= list.length - size; k++) for (const rest of choose(list, size - 1, k + 1)) all.push([list[k], ...rest]);
  return all;
}
const without = (can, outs) => { const c = can.slice(); for (const [i, m] of outs) c[i] &= ~m; return c; };

// The next number a person could work out, with the reason. `want` is a square to try first.
function nextStep(g, want) {
  let can = options(g);
  const easy = (want !== undefined && !g[want] && single(g, can, want)) || single(g, can);
  if (easy) return easy;
  const tries = [...ruleOuts(g, can)];
  for (const t of tries) {
    const s = single(g, without(can, t.outs));
    if (s && !t.cells.includes(s.i)) return { i: s.i, n: s.n, level: 3, why: 'pair', cells: t.cells, nums: t.nums };
  }
  for (;;) {
    const t = ruleOuts(g, can).next().value;
    if (!t) return null;
    can = without(can, t.outs);
    const s = single(g, can);
    if (s) return { i: s.i, n: s.n, level: 3, why: 'steps' };
  }
}

// How hard a puzzle is: the hardest kind of reasoning it needs, from 1 to 3, or 0 if it would take a guess.
function grade(puzzle) {
  const g = puzzle.slice();
  let can = options(g), hardest = 1;
  while (g.includes(0)) {
    const s = single(g, can);
    if (s) {
      hardest = Math.max(hardest, s.level);
      g[s.i] = s.n; can[s.i] = 0;
      for (const j of peers[s.i]) can[j] &= ~bit(s.n);
      continue;
    }
    const t = ruleOuts(g, can).next().value;
    if (!t) return 0;
    hardest = 3;
    can = without(can, t.outs);
  }
  return hardest;
}

// clues: how many numbers to leave showing, at least. grades: the reasoning a puzzle of this level may need.
const LEVELS = {
  easy: { name: 'Easy', clues: 42, grades: [1] },
  medium: { name: 'Medium', clues: 32, grades: [1, 2] },
  hard: { name: 'Hard', clues: 26, grades: [3] },
};

// Takes numbers away in opposite pairs, keeping exactly one answer, until few enough are left.
function makePuzzle(level, random) {
  const { clues, grades } = LEVELS[level];
  const order = () => shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], random);
  for (;;) {
    const answer = answers(Array(81).fill(0), 1, order)[0];
    const start = answer.slice();
    let left = 81;
    for (const i of shuffled(squares.slice(0, 41), random)) {
      const j = 80 - i, size = i === j ? 1 : 2;
      if (left - size < clues) continue;
      const was = [start[i], start[j]];
      start[i] = 0; start[j] = 0;
      if (hasOneAnswer(start)) left -= size;
      else { start[i] = was[0]; start[j] = was[1]; }
    }
    if (grades.includes(grade(start))) return { level, start, answer };
  }
}

// Checks a saved game before trusting it.
function isWhole(p) {
  const grid = (g, low) => Array.isArray(g) && g.length === 81 && g.every((n) => Number.isInteger(n) && n >= low && n <= 9);
  return Boolean(p) && Boolean(LEVELS[p.level]) && grid(p.start, 0) && grid(p.answer, 1)
    && p.start.every((n, i) => !n || n === p.answer[i])
    && units.every((u) => u.cells.reduce((m, i) => m | bit(p.answer[i]), 0) === ALL);
}

return { LEVELS, bit, numbers, rowOf, colOf, boxOf, peers, answers, hasOneAnswer, nextStep, grade, makePuzzle, isWhole };
})();
