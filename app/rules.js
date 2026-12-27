// The rules of Klondike solitaire, one card at a time from the deck. Nothing here touches the page.
// A game is { t: seven columns of { id, up }, s: deck, w: turned-over cards, f: how many cards are home in each suit }.
// A card's id is suit * 13 + rank: suits run spades, hearts, clubs, diamonds, and ranks run ace (0) to king (12).
const Rules = (() => {
const RANK_WORDS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const SUIT_WORDS = ['spades', 'hearts', 'clubs', 'diamonds'];
const rankOf = (id) => id % 13;
const suitOf = (id) => Math.floor(id / 13);
const nameOf = (id) => RANK_WORDS[rankOf(id)] + ' of ' + SUIT_WORDS[suitOf(id)];

function dealGame(seed) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const x = deck[i]; deck[i] = deck[j]; deck[j] = x;
  }
  const t = [];
  for (let c = 0; c < 7; c++) t.push(deck.splice(0, c + 1).map((id, i) => ({ id, up: i === c })));
  return { t, s: deck, w: [], f: [0, 0, 0, 0] };
}
const copyGame = (g) => JSON.parse(JSON.stringify(g));
const fitsHome = (g, id) => g.f[suitOf(id)] === rankOf(id);
function fitsColumn(g, id, c) {
  const col = g.t[c];
  if (!col.length) return rankOf(id) === 12;
  const top = col[col.length - 1].id;
  return rankOf(id) === rankOf(top) - 1 && suitOf(id) % 2 !== suitOf(top) % 2;
}
function runOf(g, src) {
  if (src.k === 'w') return g.w.slice(-1);
  if (src.k === 'f') return g.f[src.c] ? [src.c * 13 + g.f[src.c] - 1] : [];
  const cards = g.t[src.c].slice(src.i);
  return cards.length && cards[0].up ? cards.map((x) => x.id) : [];
}
function isLegal(g, src, dest) {
  const run = runOf(g, src);
  if (!run.length || (src.k === dest.k && src.c === dest.c)) return false;
  if (dest.k === 'f') return src.k !== 'f' && run.length === 1 && suitOf(run[0]) === dest.c && fitsHome(g, run[0]);
  return fitsColumn(g, run[0], dest.c);
}
function applyMove(g0, src, dest) {
  const g = copyGame(g0);
  const run = runOf(g, src);
  if (src.k === 'w') g.w.pop();
  else if (src.k === 'f') g.f[src.c]--;
  else {
    g.t[src.c].splice(src.i);
    const left = g.t[src.c];
    if (left.length) left[left.length - 1].up = true;
  }
  if (dest.k === 'f') g.f[dest.c]++;
  else run.forEach((id) => g.t[dest.c].push({ id, up: true }));
  return g;
}
function drawCard(g0) {
  const g = copyGame(g0);
  if (g.s.length) g.w.push(g.s.pop());
  else { g.s = g.w.reverse(); g.w = []; }
  return g;
}
function bestSpot(g, src) {
  const run = runOf(g, src);
  if (!run.length) return null;
  const home = { k: 'f', c: suitOf(run[0]) };
  if (isLegal(g, src, home)) return home;
  if (src.k === 't' && src.i === 0 && rankOf(run[0]) === 12) return null;
  const cols = [0, 1, 2, 3, 4, 5, 6].filter((c) => isLegal(g, src, { k: 't', c }));
  const c = cols.find((x) => g.t[x].length) ?? cols[0];
  return c === undefined ? null : { k: 't', c };
}
function findHint(g) {
  const tops = g.t.map((col, c) => ({ k: 't', c, i: col.length - 1 })).filter((s) => s.i >= 0);
  if (g.w.length) tops.push({ k: 'w' });
  for (const src of tops) {
    const id = runOf(g, src)[0];
    if (fitsHome(g, id)) return { src, dest: { k: 'f', c: suitOf(id) } };
  }
  const starts = g.t.map((col, c) => ({ k: 't', c, i: col.findIndex((x) => x.up) })).filter((s) => s.i >= 0);
  for (const src of starts.filter((s) => s.i > 0)) {
    const dest = bestSpot(g, src);
    if (dest) return { src, dest };
  }
  if (g.w.length) {
    const dest = bestSpot(g, { k: 'w' });
    if (dest) return { src: { k: 'w' }, dest };
  }
  const kingWaiting = starts.some((s) => s.i > 0 && rankOf(g.t[s.c][s.i].id) === 12) || g.w.concat(g.s).some((id) => rankOf(id) === 12);
  if (kingWaiting) {
    for (const src of starts.filter((s) => s.i === 0)) {
      const dest = bestSpot(g, src);
      if (dest) return { src, dest };
    }
  }
  const useful = g.s.concat(g.w).some((id) => fitsHome(g, id) || [0, 1, 2, 3, 4, 5, 6].some((c) => fitsColumn(g, id, c)));
  return useful ? { draw: true } : null;
}
const isWon = (g) => g.f.every((n) => n === 13);
const isOpen = (g) => !isWon(g) && !g.s.length && !g.w.length && g.t.every((col) => col.every((x) => x.up));

// Plays the deal out by always taking the hint. If that wins, the deal can be won.
function hintsWin(g) {
  for (let n = 0; n < 600; n++) {
    if (isWon(g)) return true;
    const h = findHint(g);
    if (!h) return false;
    g = h.draw ? drawCard(g) : applyMove(g, h.src, h.dest);
  }
  return false;
}
function winnableSeed(random) {
  let seed = random();
  for (let n = 0; n < 200 && !hintsWin(dealGame(seed)); n++) seed = random();
  return seed;
}
// True when a saved game holds each of the 52 cards exactly once.
function isWhole(g) {
  try {
    const ids = g.s.concat(g.w, g.t.flat().map((x) => x.id));
    g.f.forEach((n, s) => { for (let r = 0; r < n; r++) ids.push(s * 13 + r); });
    return g.t.length === 7 && g.f.length === 4 && ids.length === 52 && new Set(ids).size === 52
      && ids.every((id) => Number.isInteger(id) && id >= 0 && id < 52);
  } catch (e) { return false; }
}

return { rankOf, suitOf, nameOf, dealGame, runOf, isLegal, applyMove, drawCard, bestSpot, findHint, isWon, isOpen, hintsWin, winnableSeed, isWhole };
})();
