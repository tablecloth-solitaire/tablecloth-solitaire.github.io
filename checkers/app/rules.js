// The rules of American checkers, and the computer player. No page, no saving: game.js does that. Runs in node too, for the tests.
//
// A board is a list of 64 numbers, from the top left square to the bottom right.
// 0 is empty, 1 a red piece, 2 a red king, -1 a cream piece, -2 a cream king. Red starts at the bottom and moves up.
// A side is 1 (red) or -1 (cream). A move is the list of squares a piece touches, like [40, 33] or [40, 26, 12].
const Rules = (() => {
const RED = 1, CREAM = -1, QUIET = 80; // 80 moves, 40 each, with nothing taken and no plain piece moved: a draw
const LEVELS = { easy: { name: 'Easy' }, medium: { name: 'Medium' }, hard: { name: 'Hard' } };
const row = (i) => i >> 3, col = (i) => i & 7;
const isDark = (i) => (row(i) + col(i)) % 2 === 1;
const DARK = Array.from({ length: 64 }, (_, i) => i).filter(isDark);

// For each square, the next square and the one after it in each direction: up left, up right, down left, down right. -1 is off the board.
const NEXT = [], OVER = [];
for (let i = 0; i < 64; i++) {
  const at = (r, c) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1), r = row(i), c = col(i);
  NEXT.push([at(r - 1, c - 1), at(r - 1, c + 1), at(r + 1, c - 1), at(r + 1, c + 1)]);
  OVER.push([at(r - 2, c - 2), at(r - 2, c + 2), at(r + 2, c - 2), at(r + 2, c + 2)]);
}
const from = (p) => (p === 1 ? 0 : p === -1 ? 2 : 0), to = (p) => (p === 1 ? 2 : 4); // a plain red piece only goes up, a cream one down
const start = () => Array.from({ length: 64 }, (_, i) => (!isDark(i) ? 0 : row(i) < 3 ? CREAM : row(i) > 4 ? RED : 0));
const crowned = (p, i) => (p === 1 && i < 8 ? 2 : p === -1 && i > 55 ? -2 : p);

// Every whole jump from one square, each to its very end: a jump that can go on has to. A piece that reaches the far side stops there and is crowned.
function jumpsFrom(b, i) {
  const p = b[i], side = Math.sign(p), out = [], path = [i];
  if (!p) return out;
  const go = (at) => {
    let on = false;
    for (let d = from(p); d < to(p); d++) {
      const mid = NEXT[at][d], land = OVER[at][d];
      if (land < 0 || b[land] || b[mid] * side >= 0) continue;
      on = true;
      const taken = b[mid];
      b[mid] = 0; path.push(land);
      if (crowned(p, land) !== p) out.push(path.slice()); else go(land);
      path.pop(); b[mid] = taken;
    }
    if (!on && path.length > 1) out.push(path.slice());
  };
  b[i] = 0; go(i); b[i] = p; // the piece's own square is empty while it jumps, so a king can come back round to it
  return out;
}
function movesOf(b, side) {
  const jumps = [];
  for (const i of DARK) if (b[i] * side > 0) jumps.push(...jumpsFrom(b, i));
  if (jumps.length) return jumps; // if you can jump, you must. Any jump will do: it needn't be the longest.
  const out = [];
  for (const i of DARK) {
    const p = b[i];
    if (p * side > 0) for (let d = from(p); d < to(p); d++) { const t = NEXT[i][d]; if (t >= 0 && !b[t]) out.push([i, t]); }
  }
  return out;
}
const isJump = (m) => Math.abs(row(m[0]) - row(m[1])) === 2;
const takenBy = (m) => (isJump(m) ? m.slice(1).map((sq, k) => (sq + m[k]) / 2) : []);
function play(b, m) {
  const n = b.slice(), end = m[m.length - 1], p = n[m[0]];
  n[m[0]] = 0;
  for (const sq of takenBy(m)) n[sq] = 0;
  n[end] = crowned(p, end);
  return n;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const count = (b, side) => b.reduce((n, p) => n + (p * side > 0), 0);
const key = (b, side) => b.join('') + side;

// Plays a whole list of moves from the start and says where that leaves things. null if any of them isn't allowed, so a damaged save can't get in.
function replay(first, moves) {
  if (first !== RED && first !== CREAM) return null;
  let b = start(), side = first, quiet = 0;
  const seen = {}, boards = [b];
  const see = () => (seen[key(b, side)] = (seen[key(b, side)] || 0) + 1);
  let times = see(), result = null;
  for (const m of moves) {
    if (result || !Array.isArray(m) || !movesOf(b, side).some((x) => same(x, m))) return null;
    quiet = isJump(m) || Math.abs(b[m[0]]) === 1 ? 0 : quiet + 1;
    b = play(b, m); side = -side; boards.push(b);
    times = see();
    result = over(b, side, quiet, times);
  }
  return { board: b, side, quiet, seen, boards, result };
}
// A side with no pieces, or none that can move, has lost.
function over(b, side, quiet, times) {
  if (!movesOf(b, side).length) return { winner: -side, why: count(b, side) ? 'stuck' : 'all' };
  if (times >= 3) return { winner: 0, why: 'again' };
  if (quiet >= QUIET) return { winner: 0, why: 'quiet' };
  return null;
}

/* The computer. It looks ahead, supposing that both sides play their best move, and prefers more pieces, more kings and a guarded home row. */

function worth(b, side) {
  let sum = 0, mine = 0, theirs = 0, kings = 0;
  const my = [], their = [];
  for (const i of DARK) {
    const p = b[i];
    if (!p) continue;
    const s = p > 0 ? 1 : -1, r = s > 0 ? 7 - row(i) : row(i), c = col(i); // r: how far it has come
    if (s === side) { mine++; my.push(i); } else { theirs++; their.push(i); }
    if (p === 2 || p === -2) { kings += s === side ? 1 : -1; sum += s * (150 + (r > 1 && r < 6 && c > 1 && c < 6 ? 6 : 0)); }
    else sum += s * (100 + r * 3 + (r === 0 && (c === 1 || c === 2 || c === 5 || c === 6) ? 11 : 0) + (c > 1 && c < 6 && r > 1 && r < 5 ? 3 : 0));
  }
  sum *= side;
  // When ahead, trades help, and kings should go after what's left instead of wandering.
  if (mine !== theirs && mine + theirs) sum += (mine > theirs ? 1 : -1) * Math.round(60 * Math.abs(mine - theirs) / (mine + theirs));
  if (mine + theirs <= 8 && kings) {
    let far = 0; const [hunt, prey, s] = sum > 0 ? [my, their, 1] : [their, my, -1];
    for (const a of hunt) if (Math.abs(b[a]) === 2) { let near = 9; for (const t of prey) near = Math.min(near, Math.max(Math.abs(row(a) - row(t)), Math.abs(col(a) - col(t)))); far += near; }
    sum -= s * far * 2;
    // A lone king is safe in the two double corners, so press it out of them.
    for (const t of prey) if (t === 1 || t === 8 || t === 55 || t === 62) sum -= s * 8;
  }
  return sum;
}
// work: how many positions it may look at. The same position and the same luck always give the same move, on any phone.
function search(b, side, depth, work, best) {
  let left = work;
  const go = (b, side, depth, low, high, ply) => {
    if (left-- <= 0) return 0;
    const moves = movesOf(b, side);
    if (!moves.length) return ply - 10000;
    if (depth <= 0 && (!isJump(moves[0]) || ply > 24)) return worth(b, side); // never stops to count in the middle of a trade
    if (moves.length > 2) moves.sort((x, y) => y.length - x.length);
    for (const m of moves) {
      const v = -go(play(b, m), -side, depth - 1, -high, -low, ply + 1);
      if (v > low) low = v;
      if (low >= high || left <= 0) break;
    }
    return low;
  };
  let scored = best.map((m) => ({ m, v: 0 }));
  for (let d = 1; d <= depth; d++) {
    const now = [];
    for (const { m } of scored) { now.push({ m, v: -go(play(b, m), -side, d - 1, -20000, 20000, 1) }); if (left <= 0) break; }
    if (left <= 0) break; // ran out part way: keep the last full look
    scored = now.sort((x, y) => y.v - x.v);
    if (Math.abs(scored[0].v) > 9000) break;
  }
  return scored;
}
// How far each level looks, how much it wobbles between moves it thinks are close, and how often it doesn't look ahead at all.
const SKILL = {
  easy: { depth: 2, work: 3000, wobble: 50, slip: 0.42 },
  medium: { depth: 3, work: 20000, wobble: 45, slip: 0.2 },
  hard: { depth: 9, work: 40000, wobble: 0, slip: 0 },
};
// chance() gives a number from 0 up to 1. seen says how often each position has come up, so that it doesn't go round in circles when it's winning.
function choose(b, side, level, chance, seen = {}) {
  const all = movesOf(b, side), s = SKILL[level];
  if (all.length < 2) return all[0] || null;
  if (chance() < s.slip) return all[Math.floor(chance() * all.length)];
  const scored = search(b, side, s.depth, s.work, all);
  for (const x of scored) {
    x.v += (chance() - 0.5) * 2 * s.wobble + chance() * 0.5;
    const times = seen[key(play(b, x.m), -side)] || 0;
    if (times && level !== 'easy') x.v = times > 1 ? 0 : x.v * 0.6;
  }
  return scored.sort((x, y) => y.v - x.v)[0].m;
}
return { RED, CREAM, QUIET, LEVELS, SKILL, DARK, isDark, row, col, start, movesOf, isJump, takenBy, play, same, count, key, replay, over, worth, choose, crowned };
})();
if (typeof module !== 'undefined') module.exports = Rules;
