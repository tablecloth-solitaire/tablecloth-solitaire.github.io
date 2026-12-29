// The rules of chess and the computer player. Nothing here touches the page, so it can be tested by itself.
const Rules = (() => {
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BLACK = 8;
// The board is 16 wide with only the left 8 used, so one test (sq & 136) says whether a square is off the board. a1 is 0, h8 is 119.
const at = (name) => (name.charCodeAt(1) - 49) * 16 + name.charCodeAt(0) - 97;
const nameOf = (sq) => 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);
const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14], KING = [1, -1, 16, -16, 17, 15, -17, -15], ROOK = [1, -1, 16, -16], BISHOP = [17, 15, -17, -15];
const STEPS = [, , KNIGHT, BISHOP, ROOK, KING, KING];
const SQUARES = [];
for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) SQUARES.push(r * 16 + f);
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LETTERS = ' PNBRQK';

function read(fen) {
  const [rows, turn, castle, ep, half, full] = fen.split(' '), p = { b: new Int8Array(128), turn: turn === 'w' ? 0 : BLACK, castle: 0, ep: -1, half: +half || 0, full: +full || 1, king: [0, 0], undo: [] };
  rows.split('/').forEach((row, i) => {
    let sq = (7 - i) * 16;
    for (const c of row) {
      if (c >= '1' && c <= '8') { sq += +c; continue; }
      const kind = LETTERS.indexOf(c.toUpperCase()), side = c === c.toUpperCase() ? 0 : BLACK;
      p.b[sq] = kind | side;
      if (kind === K) p.king[side >> 3] = sq;
      sq++;
    }
  });
  for (const c of castle) if (c !== '-') p.castle |= 1 << 'KQkq'.indexOf(c);
  if (ep && ep !== '-') p.ep = at(ep);
  return p;
}
// The position in the usual one-line form. The en passant square is only given when that capture can really be made,
// so two positions are the same exactly when the first four parts are.
function write(p) {
  let rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', gap = 0;
    for (let f = 0; f < 8; f++) {
      const x = p.b[r * 16 + f];
      if (!x) { gap++; continue; }
      if (gap) { row += gap; gap = 0; }
      row += x & BLACK ? LETTERS[x & 7].toLowerCase() : LETTERS[x & 7];
    }
    rows.push(row + (gap || ''));
  }
  const ep = p.ep >= 0 && legal(p).some((m) => m >> 17 === 2);
  return [rows.join('/'), p.turn ? 'b' : 'w', [...'KQkq'].filter((_, i) => p.castle >> i & 1).join('') || '-', ep ? nameOf(p.ep) : '-', p.half, p.full].join(' ');
}
const same = (p) => write(p).split(' ').slice(0, 4).join(' ');

function attacked(p, sq, by) {
  const b = p.b, down = by ? 16 : -16;
  for (const d of [down - 1, down + 1]) if (!((sq + d) & 136) && b[sq + d] === (P | by)) return true;
  for (const d of KNIGHT) if (!((sq + d) & 136) && b[sq + d] === (N | by)) return true;
  for (let i = 0; i < 8; i++) {
    const d = KING[i], slider = i < 4 ? R : B;
    let t = sq + d, first = true;
    while (!(t & 136)) {
      const x = b[t];
      if (x) { if ((x & BLACK) === by) { const k = x & 7; if (k === slider || k === Q || (first && k === K)) return true; } break; }
      t += d; first = false;
    }
  }
  return false;
}
const inCheck = (p, side = p.turn) => attacked(p, p.king[side >> 3], side ^ BLACK);

// A move is one number: from, to (7 bits each), what a pawn turns into (3 bits), and its kind: 1 two steps, 2 en passant, 3 castling.
const move = (from, to, into = 0, kind = 0) => from | to << 7 | into << 14 | kind << 17;
const from = (m) => m & 127, to = (m) => m >> 7 & 127, into = (m) => m >> 14 & 7, kindOf = (m) => m >> 17;
const spell = (m) => nameOf(from(m)) + nameOf(to(m)) + (into(m) ? LETTERS[into(m)].toLowerCase() : '');

// Every move that follows how the pieces go, including ones that would leave the king in check. make() sorts those out.
function moves(p, takes) {
  const b = p.b, me = p.turn, out = [];
  for (const s of SQUARES) {
    const x = b[s];
    if (!x || (x & BLACK) !== me) continue;
    const k = x & 7;
    if (k === P) {
      const up = me ? -16 : 16, row = s >> 4, last = me ? 1 : 6;
      const add = (t, kind) => { if (row === last) for (const i of takes ? [Q] : [Q, R, B, N]) out.push(move(s, t, i)); else out.push(move(s, t, 0, kind)); };
      if (!b[s + up]) {
        if (!takes || row === last) add(s + up, 0);
        if (!takes && row === (me ? 6 : 1) && !b[s + 2 * up]) add(s + 2 * up, 1);
      }
      for (const d of [up - 1, up + 1]) {
        const t = s + d;
        if (t & 136) continue;
        if (b[t] && (b[t] & BLACK) !== me) add(t, 0); else if (t === p.ep) add(t, 2);
      }
      continue;
    }
    const far = k >= B && k <= Q;
    for (const d of STEPS[k]) {
      let t = s + d;
      while (!(t & 136)) {
        const y = b[t];
        if (!y) { if (!takes) out.push(move(s, t)); } else { if ((y & BLACK) !== me) out.push(move(s, t)); break; }
        if (!far) break;
        t += d;
      }
    }
    if (k === K && !takes) {
      const can = p.castle >> (me ? 2 : 0), foe = me ^ BLACK;
      if (can & 1 && !b[s + 1] && !b[s + 2] && !attacked(p, s, foe) && !attacked(p, s + 1, foe) && !attacked(p, s + 2, foe)) out.push(move(s, s + 2, 0, 3));
      if (can & 2 && !b[s - 1] && !b[s - 2] && !b[s - 3] && !attacked(p, s, foe) && !attacked(p, s - 1, foe) && !attacked(p, s - 2, foe)) out.push(move(s, s - 2, 0, 3));
    }
  }
  return out;
}
// Which castling rights are gone once something leaves or lands on a corner or a king's square.
const KEEPS = new Uint8Array(128).fill(15);
[['a1', 13], ['e1', 12], ['h1', 14], ['a8', 7], ['e8', 3], ['h8', 11]].forEach(([s, k]) => { KEEPS[at(s)] = k; });

// Makes a move. If it would leave your own king in check, it's taken straight back and the answer is false.
function make(p, m) {
  const b = p.b, f = from(m), t = to(m), me = p.turn, kind = kindOf(m), x = b[f], up = me ? -16 : 16;
  const spot = kind === 2 ? t - up : t, taken = b[spot];
  p.undo.push([m, x, taken, spot, p.castle, p.ep, p.half]);
  b[spot] = 0; b[f] = 0; b[t] = into(m) ? into(m) | me : x;
  if ((x & 7) === K) p.king[me >> 3] = t;
  if (kind === 3) { const [a, c] = t > f ? [f + 3, f + 1] : [f - 4, f - 1]; b[c] = b[a]; b[a] = 0; }
  p.castle &= KEEPS[f] & KEEPS[t];
  p.ep = kind === 1 ? f + up : -1;
  p.half = taken || (x & 7) === P ? 0 : p.half + 1;
  if (me) p.full++;
  p.turn = me ^ BLACK;
  if (inCheck(p, me)) { unmake(p); return false; }
  return true;
}
function unmake(p) {
  const b = p.b, [m, x, taken, spot, castle, ep, half] = p.undo.pop(), f = from(m), t = to(m), me = p.turn ^ BLACK;
  if (kindOf(m) === 3) { const [a, c] = t > f ? [f + 3, f + 1] : [f - 4, f - 1]; b[a] = b[c]; b[c] = 0; }
  b[t] = 0; b[spot] = taken; b[f] = x;
  if ((x & 7) === K) p.king[me >> 3] = f;
  p.castle = castle; p.ep = ep; p.half = half; p.turn = me;
  if (me) p.full--;
}
const legal = (p) => moves(p).filter((m) => make(p, m) && (unmake(p), true));

// Neither side has enough left to checkmate: bare kings, one knight or bishop, or only bishops that all stand on one color.
function tooFew(p) {
  let small = 0, shades = 0, knights = 0;
  for (const s of SQUARES) {
    const k = p.b[s] & 7;
    if (!k || k === K) continue;
    if (k !== N && k !== B) return false;
    small++; if (k === N) knights++; else shades |= 1 << ((s >> 4) + s & 1);
  }
  return small < 2 || (!knights && shades !== 3);
}

/* A whole game: where it started and the moves so far. */

function game(list = [], fen = START) {
  const p = read(fen), g = { p, list: [], seen: [same(p)] };
  for (const word of list) if (!play(g, word)) return null;
  return g;
}
function play(g, word) {
  if (over(g)) return false;
  const m = legal(g.p).find((x) => spell(x) === word);
  if (m === undefined) return false;
  make(g.p, m); g.list.push(word); g.seen.push(same(g.p));
  return true;
}
function back(g) { unmake(g.p); g.list.pop(); g.seen.pop(); }
// Why the game is over: 'mate', 'stalemate', 'few', 'three', 'fifty', or null if it isn't.
function over(g) {
  const p = g.p;
  if (!legal(p).length) return inCheck(p) ? 'mate' : 'stalemate';
  if (tooFew(p)) return 'few';
  const now = g.seen[g.seen.length - 1];
  if (g.seen.filter((x) => x === now).length >= 3) return 'three';
  return p.half >= 100 ? 'fifty' : null;
}

/* What a position is worth, in hundredths of a pawn, for the side to move. All worked out from simple ideas, not from a table of openings. */

const WORTH = [0, 100, 320, 330, 500, 900, 0], MATE = 30000;
const HOME = [0, 1, 1, 0, 0, 0, 1, 1]; // where a king is safe while the queens are on
function worth(p) {
  const b = p.b, sum = [0, 0], pawns = [new Int8Array(8), new Int8Array(8)], army = [0, 0], out = [0, 0], bishops = [0, 0];
  for (const s of SQUARES) { const x = b[s], k = x & 7; if (!k) continue; const c = x >> 3; if (k === P) pawns[c][s & 7]++; else if (k !== K) army[c] += WORTH[k]; }
  const heavy = Math.min(1, (army[0] + army[1]) / 5000);
  for (const s of SQUARES) {
    const x = b[s], k = x & 7;
    if (!k) continue;
    const c = x >> 3, f = s & 7, row = c ? 7 - (s >> 4) : s >> 4, mid = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs((s >> 4) - 3.5));
    let v = WORTH[k];
    if (k === P) {
      v += (f === 3 || f === 4) ? [0, -12, 4, 22, 28, 34, 50, 0][row] : (f === 2 || f === 5) ? row * 4 : row * 2;
      // A piece parked in front of the king's or queen's pawn shuts in everything behind it.
      if (row === 1 && (f === 3 || f === 4) && b[s + (c ? -16 : 16)]) v -= 28;
      if (pawns[c][f] > 1) v -= 12;
      if (!(f && pawns[c][f - 1]) && !(f < 7 && pawns[c][f + 1])) v -= 10;
      let passed = true;
      for (let t = s + (c ? -16 : 16); !(t & 136); t += c ? -16 : 16) for (const d of [-1, 0, 1]) if (!((t + d) & 136) && b[t + d] === (P | (c ? 0 : BLACK))) passed = false;
      if (passed) v += [0, 8, 12, 22, 40, 70, 110, 0][row] * (1.5 - heavy * 0.8);
    } else if (k === N) { v += mid * 13 - 22; if (!row) v -= 8; else out[c]++; }
    else if (k === B) { v += mid * 6 - 6; if (!row) v -= 10; else out[c]++; bishops[c]++; }
    else if (k === R) { if (!pawns[c][f]) v += pawns[c ^ 1][f] ? 10 : 20; if (row === 6) v += 18; }
    else if (k === Q) v += mid * 2;
    else {
      const safe = row === 0 ? HOME[f] * 34 : -22 * row - 10;
      v += safe * heavy + mid * 14 * (1 - heavy);
      if (heavy > 0.4 && row === 0 && HOME[f]) for (const d of [-1, 0, 1]) { const t = s + (c ? -16 : 16) + d; if (!(t & 136) && b[t] === (P | c << 3)) v += 9; }
    }
    sum[c] += v;
  }
  for (const c of [0, 1]) {
    if (bishops[c] > 1) sum[c] += 28;
    // Bringing the queen out before the knights and bishops is a poor habit.
    if (heavy > 0.8 && out[c] < 2 && b[c ? 115 : 3] !== (Q | c << 3)) sum[c] -= 30;
    // Far ahead with little left: drive the other king to the edge and bring your own king closer.
    if (army[c ^ 1] <= 330 && army[c] >= army[c ^ 1] + 400 && !pawns[c ^ 1].some(Boolean)) {
      const a = p.king[c], z = p.king[c ^ 1], edge = Math.max(Math.abs((z & 7) - 3.5), Math.abs((z >> 4) - 3.5)) + Math.min(Math.abs((z & 7) - 3.5), Math.abs((z >> 4) - 3.5));
      sum[c] += 120 + edge * 24 - 9 * (Math.abs((a & 7) - (z & 7)) + Math.abs((a >> 4) - (z >> 4)));
    }
  }
  return Math.round((sum[0] - sum[1]) * (p.turn ? -1 : 1));
}

/* Looking ahead */

let ticks = 0, until = Infinity, stopped = false, tries, forgets = null;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const gain = (p, m) => { const y = p.b[to(m)] & 7; return y ? WORTH[y] * 10 - WORTH[p.b[from(m)] & 7] + 10000 : into(m) || kindOf(m) === 2 ? 9000 : tries[from(m) << 7 | to(m)] || 0; };
function sorted(p, list) { const s = list.map((m) => [gain(p, m), m]); s.sort((a, b) => b[0] - a[0]); return s.map((x) => x[1]); }
// Only captures, until the position is quiet, so the computer doesn't stop counting halfway through a swap.
function calm(p, lo, hi, deep = 0) {
  if (!(++ticks & 511) && now() > until) stopped = true;
  if (stopped) return 0;
  const still = worth(p);
  if (still >= hi || deep > 9) return still;
  if (still > lo) lo = still;
  for (const m of sorted(p, moves(p, true))) {
    const y = p.b[to(m)] & 7;
    if (still + (WORTH[y] || 100) + (into(m) ? 800 : 0) + 150 < lo) continue;
    if (!make(p, m)) continue;
    const v = -calm(p, -hi, -lo, deep + 1);
    unmake(p);
    if (v >= hi) return v;
    if (v > lo) lo = v;
  }
  return lo;
}
function look(p, deep, lo, hi, ply) {
  if (!(++ticks & 511) && now() > until) stopped = true;
  if (stopped) return 0;
  const check = inCheck(p);
  if (check && ply < 8) deep++;
  if (deep <= 0) return calm(p, lo, hi);
  if (p.half >= 100 || tooFew(p)) return 0;
  let any = false, best = -MATE;
  for (const m of sorted(p, moves(p))) {
    // What the easier levels don't notice: captures by some of your pieces.
    const missed = forgets && ply === 1 && forgets.has(from(m)) && p.b[to(m)];
    if (!make(p, m)) continue;
    any = true;
    if (missed) { unmake(p); continue; }
    const v = -look(p, deep - 1, -hi, -Math.max(lo, best), ply + 1);
    unmake(p);
    if (stopped) return 0;
    if (v > best) best = v;
    if (best >= hi) { if (!p.b[to(m)]) tries[from(m) << 7 | to(m)] = (tries[from(m) << 7 | to(m)] || 0) + deep * deep; break; }
  }
  if (!any) return check ? ply - MATE : 0;
  return best === -MATE ? calm(p, lo, hi) : best;
}

// deep: how many moves ahead it looks. slip: the chance of overlooking each of your pieces when it checks what you could take.
// skip: the chance of overlooking a capture (or a checkmate) of its own. loose: how much worse than the best its pick may be.
const LEVELS = {
  easy: { name: 'Easy', deep: 2, slip: 0.8, skip: 0.7, loose: 150 },
  medium: { name: 'Medium', deep: 2, slip: 0.5, skip: 0.45, loose: 75 },
  hard: { name: 'Hard', deep: 2, slip: 0.2, skip: 0.18, loose: 35 },
  top: { name: 'Toughest', deep: 8, slip: 0, skip: 0, loose: 8, time: 1300 },
  hint: { name: '', deep: 5, slip: 0, skip: 0, loose: 0, time: 700 },
};
// Picks a move a little at a time, pausing between moves so that the page never freezes for long. The last value is the move.
function* think(g, level, chance) {
  const p = g.p, L = LEVELS[level], list = legal(p);
  if (list.length < 2) return list[0];
  let { slip, skip, loose } = L;
  tries = {}; ticks = 0; stopped = false; until = Infinity;
  if (level === 'easy') {
    // Easy looks harder when it's losing badly and eases off when it's winning, so games stay close.
    forgets = null;
    const lead = worth(p);
    if (lead > 150) { slip = 0.95; skip = 0.92; loose = 260; } else if (lead < -900) { slip = 0.6; skip = 0.5; }
  }
  const forgot = slip ? new Set(SQUARES.filter((s) => p.b[s] && (p.b[s] & BLACK) !== p.turn && chance() < slip)) : null;
  let root = sorted(p, list);
  if (skip) {
    const ends = (m) => { make(p, m); const done = !legal(p).length; unmake(p); return done; };
    const kept = root.filter((m) => !((p.b[to(m)] || ends(m)) && chance() < skip));
    if (kept.length) root = kept;
  }
  // Going back to a position from earlier in the game counts as a draw, so a side that's winning keeps trying.
  const been = new Map(root.map((m) => { make(p, m); const n = g.seen.includes(same(p)); unmake(p); return [m, n]; }));
  const end = L.time ? now() + L.time : Infinity;
  let pick = root[0];
  for (let deep = L.time ? 2 : L.deep; deep <= L.deep; deep++) {
    const scores = [];
    let best = -MATE * 2;
    for (const m of root) {
      until = end; stopped = false; forgets = forgot;
      make(p, m);
      let v = been.get(m) ? 0 : -look(p, deep - 1, -MATE, -(Math.max(best, -MATE) - loose - 1), 1);
      unmake(p);
      forgets = null; until = Infinity;
      if (stopped) break;
      // A checkmate is never one of several good ideas. It's the one to play.
      scores.push([v, m]);
      if (v > best) best = v;
      yield;
    }
    if (stopped) { stopped = false; if (scores.length > 1 && !loose) { const s = scores.reduce((a, b) => (b[0] > a[0] ? b : a)); pick = s[1]; } break; }
    scores.sort((a, b) => b[0] - a[0]);
    const good = Math.abs(best) > MATE - 100 ? scores.filter((s) => s[0] === best) : scores.filter((s) => s[0] >= best - loose);
    pick = good[Math.floor(chance() * good.length)][1];
    root = scores.map((s) => s[1]);
    if (Math.abs(best) > MATE - 100) break;
  }
  return pick;
}
function choose(g, level, chance) {
  const t = think(g, level, chance);
  for (;;) { const s = t.next(); if (s.done) return s.value; }
}

/* Danger: what could be taken for nothing, or for less than it's worth */

// What the side to move can win by capturing on one square, if both sides swap sensibly there.
function swap(p, sq) {
  let best = 0;
  const list = moves(p, true).filter((m) => to(m) === sq && p.b[sq]).sort((a, b) => WORTH[p.b[from(a)] & 7] - WORTH[p.b[from(b)] & 7]);
  for (const m of list) {
    const y = WORTH[p.b[sq] & 7];
    if (!make(p, m)) continue;
    best = Math.max(0, y - swap(p, sq));
    unmake(p);
    break;
  }
  return best;
}
// The squares of one side's pieces (not pawns) that the other side could win right now.
function danger(p, side) {
  const turn = p.turn, ep = p.ep;
  if (inCheck(p, side ^ BLACK)) return [];
  p.turn = side ^ BLACK; p.ep = -1;
  const out = SQUARES.filter((s) => p.b[s] && (p.b[s] & BLACK) === side && (p.b[s] & 7) > P && (p.b[s] & 7) < K && swap(p, s) >= 100);
  p.turn = turn; p.ep = ep;
  return out;
}
function perft(p, n) {
  if (!n) return 1;
  let sum = 0;
  for (const m of moves(p)) if (make(p, m)) { sum += n > 1 ? perft(p, n - 1) : 1; unmake(p); }
  return sum;
}
return { P, N, B, R, Q, K, BLACK, SQUARES, START, LEVELS, WORTH, at, nameOf, read, write, moves, legal, make, unmake, inCheck, attacked, tooFew, from, to, into, kindOf, spell, game, play, back, over, worth, think, choose, swap, danger, perft };
})();
if (typeof module !== 'undefined') module.exports = Rules;
