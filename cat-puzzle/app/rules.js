// The rules of the puzzle: setting up a board, checking it and working out hints.
// Nothing in here touches the page. A board of size n is n * n squares, row by row.
// patch[i] is the patch square i belongs to. answer[r] is the column of the cat in row r.
const Rules = (() => {
// deep: how many patches (or rows, or columns) the reasoning may have to look at together.
const LEVELS = {
  easy: { name: 'Easy', n: 6, deep: 1 },
  medium: { name: 'Medium', n: 7, deep: 1 },
  hard: { name: 'Hard', n: 8, deep: 2 },
  extra: { name: 'Extra hard', n: 9, deep: 3 },
};
const COLORS = 9;
const range = (n) => Array.from({ length: n }, (_, i) => i);
const shuffled = (list, random) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = random() % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const sides = (n, i) => {
  const r = Math.floor(i / n), c = i % n, out = [];
  if (r) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
};
// Why two cats can't both stand on squares i and j. Empty when they can.
function clash(n, patch, i, j) {
  if (i === j) return '';
  const r = Math.abs(Math.floor(i / n) - Math.floor(j / n)), c = Math.abs(i % n - j % n);
  return r <= 1 && c <= 1 ? 'touch' : patch[i] === patch[j] ? 'patch' : !r ? 'row' : !c ? 'column' : '';
}

// Everything about a board that the reasoning needs, worked out once.
function study(n, patch) {
  const all = range(n * n);
  const units = [
    ...range(n).map((k) => ({ kind: 'patch', k, cells: all.filter((i) => patch[i] === k) })),
    ...range(n).map((k) => ({ kind: 'row', k, cells: all.filter((i) => Math.floor(i / n) === k) })),
    ...range(n).map((k) => ({ kind: 'column', k, cells: all.filter((i) => i % n === k) })),
  ];
  const hits = all.map((i) => new Set(all.filter((j) => clash(n, patch, i, j))));
  return { n, patch, all, units, hits };
}
const groups = (list, size) => (size === 0 ? [[]] : list.flatMap((x, k) => groups(list.slice(k + 1), size - 1).map((g) => [x, ...g])));

// The next thing that can be worked out, easiest first. cats: a set of squares. open: squares that could still take a cat.
// Either a square that must have a cat, or squares that can't have one, always with the squares that show why (show) and the whole rows, columns or patches they're in (of).
function nextStep(b, cats, open, deep) {
  const left = b.units.filter((u) => !u.cells.some((i) => cats.has(i)));
  const room = new Map(left.map((u) => [u, u.cells.filter((i) => open.has(i))]));
  for (const u of left) if (room.get(u).length === 1) return { put: room.get(u)[0], why: 'only', unit: u.kind, show: u.cells, of: u.cells };
  // A cat that would leave some patch, row or column with nowhere to put its own.
  const bySize = left.slice().sort((a, c) => room.get(a).length - room.get(c).length);
  for (const u of bySize) {
    const spots = room.get(u);
    if (!spots.length) return null;
    const cross = [...open].filter((x) => !u.cells.includes(x) && spots.every((i) => b.hits[x].has(i)));
    if (cross.length) return { cross, why: 'room', unit: u.kind, show: spots, of: u.cells };
  }
  // So many patches fill just as many rows (or columns), or the other way about.
  for (let size = 2; size <= deep; size++) {
    for (const line of ['row', 'column']) {
      for (const [from, to] of [['patch', line], [line, 'patch']]) {
        const at = (i) => (to === 'patch' ? b.patch[i] : to === 'row' ? Math.floor(i / b.n) : i % b.n);
        const mine = left.filter((u) => u.kind === from && new Set(room.get(u).map(at)).size <= size);
        for (const g of groups(mine, size)) {
          const spots = g.flatMap((u) => room.get(u)), into = new Set(spots.map(at));
          if (into.size !== size) continue;
          const cross = [...open].filter((x) => into.has(at(x)) && !spots.includes(x));
          if (cross.length) return { cross, why: 'share', from, to, size, show: spots, of: g.flatMap((u) => u.cells) };
        }
      }
    }
  }
  return null;
}
// Works a board through by reasoning alone. Returns what it took, or null if it ever gets stuck.
function reason(b, deep) {
  const cats = new Set(), open = new Set(b.all), used = { only: 0, room: 0, share: 0, wide: 0, steps: 0 };
  while (cats.size < b.n) {
    const s = nextStep(b, cats, open, deep);
    if (!s) return null;
    used.steps++; used[s.why]++;
    if (s.size > 2) used.wide++;
    if (s.put !== undefined) { cats.add(s.put); open.delete(s.put); for (const j of b.hits[s.put]) open.delete(j); }
    else for (const j of s.cross) open.delete(j);
  }
  return { ...used, answer: [...cats].sort((x, y) => x - y).map((i) => i % b.n) };
}

// Finds answers by trial, up to a limit.
function answers(n, patch, limit) {
  const found = [], cols = [];
  let usedCols = 0, usedPatches = 0;
  (function row(r) {
    if (r === n) { found.push(cols.slice()); return; }
    for (let c = 0; c < n && found.length < limit; c++) {
      const p = 1 << patch[r * n + c];
      if (usedCols & (1 << c) || usedPatches & p || (r && Math.abs(cols[r - 1] - c) < 2)) continue;
      cols[r] = c; usedCols |= 1 << c; usedPatches |= p;
      row(r + 1);
      usedCols ^= 1 << c; usedPatches ^= p;
    }
  })(0);
  return found;
}

// Colors for the patches. NEAR lists the pairs that look alike, some of them only to color-blind eyes;
// those are kept off patches that share an edge. The thick seams still tell every patch apart without color.
function paint(n, patch, near, random) {
  const meets = new Set();
  range(n * n).forEach((i) => sides(n, i).forEach((j) => { if (patch[i] < patch[j]) meets.add(patch[i] * n + patch[j]); }));
  const pairs = [...meets].map((m) => [Math.floor(m / n), m % n]);
  let best = null;
  for (let t = 0; t < 1500; t++) {
    const colors = shuffled(range(COLORS), random).slice(0, n);
    const cost = pairs.reduce((s, [a, b]) => s + near[colors[a]][colors[b]], 0);
    if (!best || cost < best.cost) best = { colors, cost };
    if (!cost) break;
  }
  return best.colors;
}

// Boards come ready-made from boards.js, where each is one string of patch letters, row by row.
// Turning and flipping gives eight different-looking boards from each one, and the rules don't mind.
function turn(n, patch, way) {
  return range(n * n).map((i) => {
    let r = Math.floor(i / n), c = i % n;
    if (way & 1) r = n - 1 - r;
    if (way & 2) c = n - 1 - c;
    return way & 4 ? patch[c * n + r] : patch[r * n + c];
  });
}
function makePuzzle(level, text, near, random) {
  const { n } = LEVELS[level], patch = turn(n, [...text].map((x) => x.charCodeAt(0) - 65), random() % 8);
  return { level, n, patch, answer: answers(n, patch, 1)[0], colors: paint(n, patch, near, random) };
}

// A saved board is only trusted if it holds together.
function isWhole(p) {
  const L = p && Object.prototype.hasOwnProperty.call(LEVELS, p.level) && LEVELS[p.level];
  if (!L || p.n !== L.n) return false;
  const nums = (a, len, top) => Array.isArray(a) && a.length === len && a.every((x) => Number.isInteger(x) && x >= 0 && x < top);
  if (!nums(p.patch, p.n * p.n, p.n) || !nums(p.answer, p.n, p.n) || !nums(p.colors, p.n, COLORS) || new Set(p.colors).size !== p.n) return false;
  const found = answers(p.n, p.patch, 2);
  return found.length === 1 && found[0].join() === p.answer.join();
}

return { LEVELS, COLORS, range, sides, clash, study, nextStep, shuffled, reason, answers, turn, makePuzzle, isWhole };
})();
