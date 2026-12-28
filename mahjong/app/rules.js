// The rules of mahjong solitaire: the shapes, which tiles can move, dealing, shuffling and looking for a way to win. No drawing here.
const Rules = (() => {
const LEVELS = {
  easy: { name: 'Easy', tiles: 48 },
  medium: { name: 'Medium', tiles: 72 },
  hard: { name: 'Hard', tiles: 100 },
  full: { name: 'Full set', tiles: 144 },
};
// Every shape is at most 8 tiles wide, so tiles stay big on a phone. One string per layer, from the table up;
// 'row:first-last' counts in tiles, and halves sit across two tiles below.
const SHAPES = {
  easy: [
    ['0:1-4 1:0-5 2:0-5 3:0-5 4:0-5 5:1-4', '1:2-3 2:1-4 3:1-4 4:2-3', '2:2-3 3:2-3'],
    ['0:0-1,4-5 1:0-1,4-5 2:0-5 3:0-5 4:0-1,4-5 5:0-1,4-5', '0.5:0-1,4-5 1.5:0-1,4-5 2.5:0-1,4-5 3.5:0-1,4-5 4.5:0-1,4-5'],
    ['0:0-0,2-3,5-5 1:1-4 2:0-5 3:0-5 4:1-4 5:0-0,2-3,5-5', '0.5:2-3 1.5:1-4 2.5:1-4 3.5:1-4 4.5:2-3', '2:2-3 3:2-3'],
  ],
  medium: [
    ['0:1-5 1:0-6 2:0-6 3:0-6 4:0-6 5:0-6 6:1-5', '1:2-4 2:1-5 3:1-5 4:1-5 5:2-4', '2.5:2-4 3.5:2-4'],
    ['0:0-6 1:0-6 2:1-5 3:1-5 4:1-5 5:0-6 6:0-6', '0.5:0.5-5.5 1.5:1.5-4.5 2.5:1.5-4.5 3.5:1.5-4.5 4.5:1.5-4.5 5.5:0.5-5.5', '3:3-3'],
    ['0:0-6 1:0-6 2:0-1,5-6 3:0-1,5-6 4:0-1,5-6 5:0-6 6:0-6', '0.5:0.5-5.5 1.5:0.5-0.5,5.5-5.5 2.5:0.5-0.5,5.5-5.5 3.5:0.5-0.5,5.5-5.5 4.5:0.5-0.5,5.5-5.5 5.5:0.5-5.5', '0.5:1-5 3:0.5-0.5,5.5-5.5 5.5:1-5'],
  ],
  hard: [
    ['0:1-6 1:0-7 2:0-7 3:0-7 4:0-7 5:0-7 6:0-7 7:1-6', '1:2-5 2:1-6 3:1-6 4:1-6 5:1-6 6:2-5', '3:2-5 4:2-5'],
    ['0:0-2,5-7 1:0-7 2:0-7 3:0-7 4:0-7 5:0-7 6:0-7 7:0-2,5-7', '0.5:0-1,6-7 1.5:0-2,5-7 2.5:1-6 3.5:1-6 4.5:1-6 5.5:0-2,5-7 6.5:0-1,6-7', '3.5:3-4'],
    ['0:2-5 1:1-6 2:0-7 3:0-7 4:0-7 5:0-7 6:1-6 7:2-5', '0.5:2.5-4.5 1.5:1.5-5.5 2.5:0.5-6.5 3.5:0.5-6.5 4.5:0.5-6.5 5.5:1.5-5.5 6.5:2.5-4.5', '2.5:2.5-4.5 3.5:1.5-5.5 4.5:2.5-4.5'],
  ],
  full: [
    ['0:0-7 1:0-7 2:0-7 3:0-7 4:0-7 5:0-7 6:0-7 7:0-7', '0:1-6 1:1-6 2:1-6 3:1-6 4:1-6 5:1-6 6:1-6 7:1-6', '1:2-5 2:2-5 3:2-5 4:2-5 5:2-5 6:2-5', '2:3-4 3:3-4 4:3-4 5:3-4'],
    ['0:1-6 1:0-7 2:0-7 3:0-7 4:0-7 5:0-7 6:0-7 7:1-6', '0:2-5 1:1-6 2:1-6 3:0.5-6.5 4:0.5-6.5 5:1-6 6:1-6 7:2-5', '1:2-5 2:1.5-5.5 3:1.5-5.5 4:1.5-5.5 5:1.5-5.5 6:2-5', '2:3-4 3:2.5-4.5 4:2.5-4.5 5:3-4'],
    ['0:1-6 1:0-7 2:0-7 3:0-7 4:0-7 5:0-7 6:0-7 7:1-6', '0.5:1.5-5.5 1.5:0.5-6.5 2.5:0.5-6.5 3.5:0.5-6.5 4.5:0.5-6.5 5.5:0.5-6.5 6.5:1.5-5.5', '1:2-5 2:1-6 3:1-6 4:1-6 5:1-6 6:2-5', '2.5:3-4 3.5:2.5-4.5 4.5:3-4'],
  ],
};
const spots = (shape) => shape.flatMap((layer, z) => layer.split(' ').filter(Boolean).flatMap((row) => {
  const [y, runs] = row.split(':');
  return runs.split(',').flatMap((run) => {
    const [a, b] = run.split('-').map(Number), out = [];
    for (let x = a; x <= b; x++) out.push({ x, y: +y, z });
    return out;
  });
}));

// For each spot: the tiles lying on it, and the ones against its left and right sides.
function study(at) {
  const near = (a, b) => Math.abs(a - b) < 1;
  return at.map((t) => ({
    over: at.flatMap((o, j) => (o.z === t.z + 1 && near(o.x, t.x) && near(o.y, t.y) ? [j] : [])),
    left: at.flatMap((o, j) => (o.z === t.z && o.x === t.x - 1 && near(o.y, t.y) ? [j] : [])),
    right: at.flatMap((o, j) => (o.z === t.z && o.x === t.x + 1 && near(o.y, t.y) ? [j] : [])),
  }));
}
// A tile can move when nothing lies on it and its left or right side is open.
const isFree = (s, on, i) => on[i] && !s[i].over.some((j) => on[j]) && (!s[i].left.some((j) => on[j]) || !s[i].right.some((j) => on[j]));
const freeOnes = (s, on) => s.flatMap((_, i) => (isFree(s, on, i) ? [i] : []));
function pairs(s, on, kind) {
  const f = freeOnes(s, on), out = [];
  for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) if (kind[f[a]] === kind[f[b]]) out.push([f[a], f[b]]);
  return out;
}

const mix = (list, random) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = random(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Takes the tiles away two at a time in a way the rules allow, and gives each two the same picture. So there is always a way to win.
// kinds: one entry for each pair. plan is that way to win. Gives null when this shape can't be cleared from here whatever the pictures are.
function dress(s, on, kinds, random) {
  for (let t = 0; t < 200; t++) {
    const left = on.slice(), kind = on.map(() => -1), deck = mix(kinds, random), plan = [];
    while (deck.length) {
      const f = freeOnes(s, left);
      if (f.length < 2) break;
      const [a, b] = mix(f, random), k = deck.pop();
      kind[a] = kind[b] = k; left[a] = left[b] = false; plan.push([a, b]);
    }
    if (!deck.length) return { kind, plan };
  }
  return null;
}
// alike(a, b) says that two pictures are easy to mix up. The smaller levels leave such pairs out.
function pickKinds(count, alike, random) {
  const all = mix([...Array(36).keys()], random), out = [];
  for (const k of all) if (out.length < count && !out.some((o) => alike(o, k))) out.push(k);
  for (const k of all) if (out.length < count && !out.includes(k)) out.push(k);
  return out;
}
function deal(level, shape, alike, random) {
  const flipX = random(2), flipY = random(2), at0 = spots(SHAPES[level][shape]);
  const w = Math.max(...at0.map((t) => t.x)), h = Math.max(...at0.map((t) => t.y));
  const at = inOrder(at0.map((t) => ({ x: flipX ? w - t.x : t.x, y: flipY ? h - t.y : t.y, z: t.z })));
  const kinds = pickKinds(at.length / 4, alike, random).flatMap((k) => [k, k]);
  const { kind, plan } = dress(study(at), at.map(() => true), kinds, random);
  return { tiles: at.map((t, i) => ({ ...t, k: kind[i] })), plan };
}
// Back to front, so each tile is drawn over the ones it hides.
const inOrder = (at) => at.slice().sort((a, b) => a.z - b.z || (a.x + a.y) - (b.x + b.y) || a.x - b.x);

// Shuffles the tiles that are left. They keep their places, unless the last few are stuck on top of each other:
// then they're set out flat on the table.
function shuffle(at, on, kind, random) {
  const left = on.flatMap((x, i) => (x ? [i] : [])), kinds = [];
  const count = {};
  for (const i of left) { count[kind[i]] = (count[kind[i]] || 0) + 1; if (count[kind[i]] % 2 === 0) kinds.push(kind[i]); }
  const s = study(at);
  let now = on.slice(), out = dress(s, now, kinds, random);
  for (let t = 0; !out && t < 50; t++) {
    // Lowest layers first, so nothing hangs in the air.
    const order = mix(at.map((_, i) => i), random).sort((a, b) => at[a].z - at[b].z);
    now = at.map(() => false);
    for (const i of order.slice(0, left.length)) now[i] = true;
    out = dress(s, now, kinds, random);
  }
  // Tiles that are gone keep their old picture, in case they're put back.
  return out && { on: now, plan: out.plan, kind: out.kind.map((k, i) => (k < 0 ? kind[i] : k)) };
}

// Looks for a way to clear everything. Gives the pairs in order, false if there is surely no way, or null if it gave up looking.
// It looks hard twice, then keeps starting over with a little luck mixed in, which finds a way faster than looking harder.
function solve(s, on0, kind, random = (n) => Math.floor(Math.random() * n), tries = 120) {
  const n = s.length, max = Math.max(...kind) + 1;
  const zob = s.map(() => [Math.floor(Math.random() * 2 ** 21), Math.floor(Math.random() * 2 ** 32)]);
  for (let t = 0; t < tries; t++) {
    const limit = t < 2 ? 3000 : 400, on = on0.slice(), path = [], dead = new Set();
    let nodes = 0, hi = 0, lo = 0, left = on.filter(Boolean).length;
    const count = Array(max).fill(0);
    on.forEach((x, i) => { if (x) count[kind[i]]++; });
    const flip = (a, b, d) => {
      for (const i of [a, b]) { on[i] = d < 0 ? false : true; hi ^= zob[i][0]; lo = (lo ^ zob[i][1]) >>> 0; }
      count[kind[a]] += d; left += d;
      if (d < 0) path.push([a, b]); else path.pop();
    };
    const go = () => {
      if (!left) return true;
      if (++nodes > limit) return null;
      const key = hi * 4294967296 + lo;
      if (dead.has(key)) return false;
      const by = Array.from({ length: max }, () => []);
      for (let i = 0; i < n; i++) if (on[i] && isFree(s, on, i)) by[kind[i]].push(i);
      // When every tile left of a picture can move, taking them all is never a mistake.
      const sure = by.findIndex((f, k) => f.length && f.length === count[k]);
      const list = [];
      if (sure >= 0) list.push([by[sure][0], by[sure][1], 0]);
      else for (const f of by) for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) {
        const gain = (i) => { on[i] = false; const g = [...s[i].left, ...s[i].right].filter((j) => on[j] && isFree(s, on, j)).length + under[i].filter((j) => on[j] && isFree(s, on, j)).length; on[i] = true; return g; };
        list.push([f[a], f[b], gain(f[a]) + gain(f[b]) + (t ? random(100) / 25 * t : 0)]);
      }
      list.sort((a, b) => b[2] - a[2]);
      let gaveUp = false;
      for (const [a, b] of list) {
        flip(a, b, -2);
        const r = go();
        if (r) return true;
        flip(a, b, 2);
        if (r === null) { gaveUp = true; break; }
      }
      if (gaveUp) return null;
      dead.add(key);
      return false;
    };
    const under = s.map(() => []);
    s.forEach((x, i) => x.over.forEach((j) => under[j].push(i)));
    const r = go();
    if (r) return path.slice();
    if (r === false) return false;
  }
  return null;
}
return { LEVELS, SHAPES, spots, study, isFree, freeOnes, pairs, dress, deal, shuffle, solve, inOrder };
})();
if (typeof module !== 'undefined') module.exports = Rules;
