// Cutting a picture into pieces, and what joins to what. Nothing about the page or the drawing is in here.
const Pieces = (() => {
// The same seed always cuts the same shapes, so a saved puzzle comes back exactly as it was.
function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(list, chance) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(chance() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const REACH = .3; // how far a tab can stick out, as a part of the piece

/* The shape of the cuts. One cut runs from 0 to 1 and bulges to one side. It's ten points: a start, then three curves of three points each. */
function cut(chance) {
  const way = chance() < .5 ? -1 : 1, shake = () => (chance() - .5) * .085;
  const T = .1, a = shake() * .6, b = shake(), c = shake() * .6, d = shake(), e = shake() * .6;
  return [[0, 0], [.2, a], [.5 + b + d, -T + c], [.5 - T + b, T + c], [.5 - 2 * T + b - d, 3 * T + c], [.5 + 2 * T + b - d, 3 * T + c], [.5 + T + b, T + c], [.5 + b + d, -T + c], [.8, e], [1, 0]].map(([x, y]) => [x, y * way]);
}
function cuts(cols, rows, seed) {
  const chance = dice(seed), across = [], down = [];
  for (let r = 1; r < rows; r++) { across[r] = []; for (let c = 0; c < cols; c++) across[r][c] = cut(chance); }
  for (let r = 0; r < rows; r++) { down[r] = []; for (let c = 1; c < cols; c++) down[r][c] = cut(chance); }
  return { across, down };
}
// The outline of one piece, w by h, as points around its own top left corner. A straight side is a single point.
function outline(made, cols, rows, id, w, h) {
  const c = id % cols, r = Math.floor(id / cols), n = Math.min(w, h), out = [];
  const flat = (y, back) => { const p = made.across[y][c].map(([t, s]) => [t * w, s * n + (y - r) * h]); return back ? p.reverse() : p; };
  const tall = (x, back) => { const p = made.down[r][x].map(([t, s]) => [s * n + (x - c) * w, t * h]); return back ? p.reverse() : p; };
  out.push(r ? flat(r, false) : [[0, 0], [w, 0]]);
  out.push(c < cols - 1 ? tall(c + 1, false) : [[w, 0], [w, h]]);
  out.push(r < rows - 1 ? flat(r + 1, true) : [[w, h], [0, h]]);
  out.push(c ? tall(c, true) : [[0, h], [0, 0]]);
  return out;
}
// Draws the outline on a canvas path.
function trace(ctx, sides, x = 0, y = 0) {
  ctx.moveTo(x + sides[0][0][0], y + sides[0][0][1]);
  for (const p of sides) {
    if (p.length === 2) ctx.lineTo(x + p[1][0], y + p[1][1]);
    else for (let i = 1; i < 10; i += 3) ctx.bezierCurveTo(x + p[i][0], y + p[i][1], x + p[i + 1][0], y + p[i + 1][1], x + p[i + 2][0], y + p[i + 2][1]);
  }
  ctx.closePath();
}

/* Sizes to offer. A picture is square, wide (4 by 3) or tall (3 by 4). */
const SIZES = { square: [[3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [8, 8], [10, 10]], wide: [[4, 3], [5, 4], [7, 5], [8, 6], [9, 7], [12, 9]] };
SIZES.tall = SIZES.wide.map(([a, b]) => [b, a]);
const SHAPES = { square: 1, wide: 4 / 3, tall: 3 / 4 };

/* A puzzle on the table.
   tray: the pieces not on the board yet, in order. null is an empty place.
   lie: for each piece on the board, how far it is from home, in pieces across and down. [0, 0] is home, and home pieces stay put.
   bunch: pieces with the same number are joined and move together.
   top: the loose pieces on the board, the one on top last. */
function start(pic, shape, cols, rows, seed, edges) {
  const all = Array.from({ length: cols * rows }, (_, i) => i), chance = dice(seed ^ 0x5EED);
  const edge = (i) => { const c = i % cols, r = Math.floor(i / cols); return !c || !r || c === cols - 1 || r === rows - 1; };
  const tray = edges ? [...shuffle(all.filter(edge), chance), ...shuffle(all.filter((i) => !edge(i)), chance)] : shuffle(all, chance);
  return { pic, shape, cols, rows, seed, tray, lie: {}, bunch: {}, top: [] };
}
const count = (g) => g.cols * g.rows;
const isHome = (g, i) => { const d = g.lie[i]; return !!d && !d[0] && !d[1]; };
const homes = (g) => Object.keys(g.lie).filter((i) => isHome(g, i)).length;
const done = (g) => homes(g) === count(g);
const mates = (g, i) => (i in g.bunch ? Object.keys(g.bunch).map(Number).filter((j) => g.bunch[j] === g.bunch[i]) : [i]);
function beside(g, i) {
  const c = i % g.cols, r = Math.floor(i / g.cols), out = [];
  if (c) out.push(i - 1); if (c < g.cols - 1) out.push(i + 1); if (r) out.push(i - g.cols); if (r < g.rows - 1) out.push(i + g.cols);
  return out;
}
// Where the middle of a piece is, in pieces across and down.
const middle = (g, i, d = g.lie[i]) => [i % g.cols + .5 + d[0], Math.floor(i / g.cols) + .5 + d[1]];
const near = (a, b, tol) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;

// Puts a piece (and whatever is joined to it) down at d. Close to home, it goes home. Close to a neighbor that's also loose, the two join.
// Answers 'home', 'join' or 'loose'.
function put(g, i, d, tol = .38) {
  const at = g.tray.indexOf(i); if (at >= 0) g.tray[at] = null;
  let set = mates(g, i);
  const settle = (list, to) => { for (const j of list) g.lie[j] = [to[0], to[1]]; };
  if (near(d, [0, 0], tol)) {
    settle(set, [0, 0]);
    for (const j of set) delete g.bunch[j];
    g.top = g.top.filter((j) => !set.includes(j));
    return 'home';
  }
  settle(set, d);
  let joined = false;
  for (let more = true; more;) {
    more = false;
    for (const j of set) {
      const n = beside(g, j).find((k) => g.lie[k] && !isHome(g, k) && !set.includes(k) && near(g.lie[j], g.lie[k], tol));
      if (n === undefined) continue;
      const others = mates(g, n), mark = Math.min(...set, ...others);
      settle(set, g.lie[n]); set = [...set, ...others];
      for (const k of set) g.bunch[k] = mark;
      joined = more = true; break;
    }
  }
  g.top = [...g.top.filter((j) => !set.includes(j)), ...set];
  return joined ? 'join' : 'loose';
}
// Puts one loose piece back in the tray, at a place if there is one. Joined pieces stay on the board.
function back(g, i, place = -1) {
  if (!g.lie[i] || isHome(g, i) || i in g.bunch) return false;
  delete g.lie[i]; g.top = g.top.filter((j) => j !== i);
  toTray(g, i, place); return true;
}
function toTray(g, i, place = -1) {
  if (place >= 0 && g.tray[place] === null) g.tray[place] = i;
  else if (place >= 0 && place < g.tray.length) g.tray.splice(place, 0, i);
  else { const hole = g.tray.indexOf(null); if (hole >= 0) g.tray[hole] = i; else g.tray.push(i); }
}
const strays = (g) => g.top.filter((i) => !(i in g.bunch));
const tidy = (g) => { const s = strays(g); s.forEach((i) => back(g, i)); return s.length; };

// The best piece to hint at: one that touches what's already home, else a corner, else anything. Loose pieces on the board count too.
function advise(g, first) {
  const waiting = [...first, ...g.top, ...g.tray].filter((i, n, a) => i !== null && a.indexOf(i) === n), corners = [0, g.cols - 1, count(g) - g.cols, count(g) - 1];
  return waiting.find((i) => beside(g, i).some((j) => isHome(g, j))) ?? waiting.find((i) => corners.includes(i)) ?? waiting[0];
}
// Is this a puzzle that can be carried on? Every piece has to be in exactly one place.
function sound(g) {
  try {
    const n = count(g), int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
    if (!int(g.cols, 2, 14) || !int(g.rows, 2, 14) || !int(g.seed, 0, 4294967295) || !(g.shape in SHAPES) || typeof g.pic !== 'string') return false;
    const inTray = g.tray.filter((i) => i !== null), onBoard = Object.keys(g.lie).map(Number), all = [...inTray, ...onBoard];
    if (all.length !== n || new Set(all).size !== n || !all.every((i) => int(i, 0, n - 1))) return false;
    if (!onBoard.every((i) => g.lie[i].length === 2 && g.lie[i].every(Number.isFinite))) return false;
    const loose = onBoard.filter((i) => !isHome(g, i));
    return g.top.length === loose.length && loose.every((i) => g.top.includes(i)) && Object.keys(g.bunch).every((i) => loose.includes(+i) && mates(g, +i).every((j) => near(g.lie[i], g.lie[j], 1e-6)));
  } catch (e) { return false; }
}
return { REACH, SIZES, SHAPES, dice, shuffle, cuts, outline, trace, start, count, isHome, homes, done, mates, beside, middle, put, back, toTray, strays, tidy, advise, sound };
})();
if (typeof module !== 'undefined') module.exports = Pieces;
