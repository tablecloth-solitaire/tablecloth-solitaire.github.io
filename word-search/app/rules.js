// The rules, with nothing about the page in them: making a puzzle and checking a line of letters.
const Rules = (() => {
const ACROSS_DOWN = [[1, 0], [0, 1]];
const SIZES = {
  easy: { cols: 8, rows: 8, count: 6, longest: 7, dirs: ACROSS_DOWN, slanting: 0, diagonal: false, ways: 'They run across and down.' },
  medium: { cols: 9, rows: 9, count: 8, longest: 8, dirs: [...ACROSS_DOWN, [1, 1], [1, -1]], slanting: 3, diagonal: true, ways: 'They run across, down and on a slant.' },
  hard: { cols: 10, rows: 10, count: 10, longest: 9, dirs: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]], slanting: 4, diagonal: true, ways: 'They run in every direction, even backward.' },
};
const ALL = SIZES.hard.dirs;
// Filler letters, in roughly the mix English uses, without the rare ones that would stand out.
const FILL = 'EEEEEEEEAAAAAAARRRRRRIIIIIIOOOOOOTTTTTTNNNNNNSSSSSLLLLLCCCCUUUDDDPPPMMMHHHGGBBFFYYWWKV';
// Rude words that random letters must never spell. Written 13 letters along, so nobody reads them by accident.
const RUDE = 'SHPX FUVG PHAG PBPX QVPX CVFF GVG FYHG JUBER OVGPU ONFGNEQ CRAVF INTVAN AVTT FCVP XVXR SNT ENCR NANY NAHF NEFR NFF PHZ FRK CBEA JNAX GJNG CEVPX PENC QNZA OBBO QLXR TBBX PUVAX WVMM CBBC GHEQ ANMV XXX UBZB ERGNEQ FRZRA YRFOB'
  .split(' ').map((w) => w.replace(/[A-Z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 52) % 26 + 65)));

const flip = (w) => [...w].reverse().join('');

// Every place a word can be read in the grid, as lists of cell numbers.
function spots(grid, cols, rows, word) {
  const out = [];
  for (let at = 0; at < grid.length; at++) {
    if (grid[at] !== word[0]) continue;
    const x = at % cols, y = Math.floor(at / cols);
    for (const [dx, dy] of ALL) {
      const ex = x + dx * (word.length - 1), ey = y + dy * (word.length - 1);
      if (ex < 0 || ey < 0 || ex >= cols || ey >= rows) continue;
      const cells = Array.from(word, (_, i) => at + i * (dx + dy * cols));
      if (cells.every((c, i) => grid[c] === word[i])) out.push(cells);
    }
  }
  return out;
}

function makePuzzle(topic, list, size, random) {
  const { cols, rows, count, longest, dirs, slanting } = SIZES[size];
  const below = (n) => random() % n;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (;;) {
    // Pick words. None may hide inside another, forward or backward.
    const words = [];
    for (const w of shuffle(list.filter((x) => x.length <= longest))) {
      if (words.length === count) break;
      if (!words.some((v) => v.includes(w) || w.includes(v) || flip(v).includes(w) || w.includes(flip(v)))) words.push(w);
    }
    if (words.length < count) throw new Error('Too few words for ' + topic);
    // Lay them down, crossing where the letters agree. The slanted ones go first, because a crowded grid leaves them no room later.
    const slants = dirs.filter(([dx, dy]) => dx && dy), straight = dirs.filter(([dx, dy]) => !dx || !dy);
    const slanted = new Set(words.slice(0, slanting));
    const grid = Array(cols * rows).fill('');
    const placed = [];
    for (const w of [...words].sort((a, b) => slanted.has(b) - slanted.has(a) || b.length - a.length)) {
      const ways = slanted.has(w) ? slants : straight;
      let done = null;
      for (let t = 0; t < 300 && !done; t++) {
        const [dx, dy] = ways[below(ways.length)];
        const n = w.length - 1;
        if (n >= cols && dx || n >= rows && dy) continue;
        const x = below(cols - Math.abs(dx) * n) + (dx < 0 ? n : 0);
        const y = below(rows - Math.abs(dy) * n) + (dy < 0 ? n : 0);
        const cells = Array.from(w, (_, i) => x + dx * i + (y + dy * i) * cols);
        if (cells.every((c, i) => !grid[c] || grid[c] === w[i])) done = cells;
      }
      if (!done) break;
      done.forEach((c, i) => { grid[c] = w[i]; });
      placed.push({ w, cells: done });
    }
    if (placed.length < count) continue;
    // Fill the gaps, then change any filler that spells something rude or repeats a word.
    const free = new Set(grid.flatMap((c, i) => (c ? [] : [i])));
    for (const i of free) grid[i] = FILL[below(FILL.length)];
    let clean = false;
    for (let t = 0; t < 200 && !clean; t++) {
      const bad = [];
      for (const r of RUDE) for (const cells of spots(grid, cols, rows, r)) if (!placed.some((p) => cells.every((c) => p.cells.includes(c)))) bad.push(cells);
      for (const p of placed) for (const cells of spots(grid, cols, rows, p.w)) if (cells[0] !== p.cells[0] || cells[1] !== p.cells[1]) bad.push(cells);
      clean = !bad.length;
      let stuck = false;
      for (const cells of bad) {
        const open = cells.filter((c) => free.has(c));
        if (!open.length) { stuck = true; break; }
        grid[open[below(open.length)]] = FILL[below(FILL.length)];
      }
      if (stuck) break;
    }
    if (!clean) continue;
    return { topic, size, grid: grid.join(''), words: shuffle(words).map((w) => { const { cells } = placed.find((p) => p.w === w); return { w, a: cells[0], b: cells[cells.length - 1] }; }) };
  }
}

// The step from one cell to another if they share a straight line, or null.
function line(cols, a, b) {
  const dx = b % cols - a % cols, dy = Math.floor(b / cols) - Math.floor(a / cols);
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return null;
  return { dx: Math.sign(dx), dy: Math.sign(dy), n: Math.max(Math.abs(dx), Math.abs(dy)) };
}
// The cell a drag points at: the nearest straight line from the start, kept inside the grid. x and y count in cells.
function aim(size, from, x, y) {
  const { cols, rows, diagonal } = SIZES[size];
  const fx = from % cols, fy = Math.floor(from / cols);
  const mx = x - fx - 0.5, my = y - fy - 0.5;
  const ax = Math.abs(mx), ay = Math.abs(my);
  let dx = Math.sign(mx), dy = Math.sign(my), n;
  if (diagonal && Math.min(ax, ay) > Math.max(ax, ay) * 0.4142) n = (ax + ay) / 2;
  else if (ax >= ay) { dy = 0; n = ax; } else { dx = 0; n = ay; }
  n = Math.round(n);
  if (dx) n = Math.min(n, dx > 0 ? cols - 1 - fx : fx);
  if (dy) n = Math.min(n, dy > 0 ? rows - 1 - fy : fy);
  return from + n * (dx + dy * cols);
}
// Which word lies between two cells, in either direction. Being one letter off at either end still counts.
function wordAt(puzzle, a, b) {
  const { cols } = SIZES[puzzle.size];
  const same = (p, q) => puzzle.words.findIndex((k) => (k.a === p && k.b === q) || (k.a === q && k.b === p));
  const exact = same(a, b);
  if (exact >= 0) return exact;
  const s = line(cols, a, b);
  if (!s || s.n < 2) return -1;
  const along = (c) => { const x = c % cols - a % cols, y = Math.floor(c / cols) - Math.floor(a / cols); const k = s.dx ? x * s.dx : y * s.dy; return x === k * s.dx && y === k * s.dy ? k : null; };
  return puzzle.words.findIndex((k) => {
    const p = along(k.a), q = along(k.b);
    return p !== null && q !== null && Math.abs(Math.min(p, q)) <= 1 && Math.abs(Math.max(p, q) - s.n) <= 1;
  });
}
// Is this a puzzle the app can use? Guards against a damaged save.
function isWhole(p) {
  const s = p && SIZES[p.size];
  if (!s || typeof p.topic !== 'string' || typeof p.grid !== 'string' || !/^[A-Z]+$/.test(p.grid) || p.grid.length !== s.cols * s.rows) return false;
  return Array.isArray(p.words) && p.words.length === s.count && p.words.every((k) => k && typeof k.w === 'string'
    && spots(p.grid, s.cols, s.rows, k.w).some((c) => c[0] === k.a && c[c.length - 1] === k.b));
}
return { SIZES, RUDE, spots, makePuzzle, line, aim, wordAt, isWhole };
})();
