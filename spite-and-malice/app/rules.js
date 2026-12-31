// The rules and the computer player, with nothing about the page in it.
// This is the old game of Spite and Malice, played with two regular decks. Suits don't matter.
// A card is a number from 0 to 103. A game is plain data, and every move gives back a new one.
const Rules = (() => {
const DECK = 104, HAND = 5, STACKS = 4, TOP = 12, KING = 12;
const SIZES = [10, 15, 20], LEVELS = ['easy', 'medium', 'hard'];
const NAMES = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const rankOf = (id) => id % 13;
const suitOf = (id) => Math.floor((id % 52) / 13);
const isWild = (id) => rankOf(id) === KING;
const nameOf = (rank) => NAMES[rank];
const last = (list) => list[list.length - 1];
const copy = (g) => ({ ...g, deck: g.deck.slice(), done: g.done.slice(), mid: g.mid.map((m) => m.slice()), piles: g.piles.map((p) => p.slice()), sides: g.sides.map((s) => s.map((x) => x.slice())), hands: g.hands.map((h) => h.slice()) });

function shuffle(cards, below) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Each side gets its pile and five cards. Whoever's pile shows the higher card goes first; if they match, it's dealt again.
function newGame(level, size, below) {
  for (;;) {
    const all = shuffle(Array.from({ length: DECK }, (_, i) => i), below);
    const piles = [all.splice(0, size), all.splice(0, size)], a = rankOf(last(piles[0])), b = rankOf(last(piles[1]));
    if (a === b) continue;
    const hands = [all.splice(0, HAND), all.splice(0, HAND)];
    return { v: 1, level, size, turn: a > b ? 0 : 1, first: a > b ? 0 : 1, over: false, begun: false, drew: 0, fresh: false, deck: all, done: [], mid: [[], [], [], []], piles, sides: [[[], [], [], []], [[], [], [], []]], hands };
  }
}

/* What can go where. The next card a middle stack needs is simply how many it holds: none means an ace. */

// A king stands in for any card, an ace included.
const fits = (rank, height) => rank === KING || rank === height;
const spots = (g, id) => [0, 1, 2, 3].filter((i) => fits(rankOf(id), g.mid[i].length));
// Where a card is: { from: 'hand' }, { from: 'pile' } or { from: 'side', at: 2 }, or null if this side can't use it now.
function find(g, id, p = g.turn) {
  if (g.hands[p].includes(id)) return { from: 'hand' };
  if (last(g.piles[p]) === id) return { from: 'pile' };
  const at = g.sides[p].findIndex((s) => last(s) === id);
  return at < 0 ? null : { from: 'side', at };
}
const canPlay = (g, id) => !g.over && !!find(g, id) && spots(g, id).length > 0;

// Draws back up to five. A deck that runs out is made again from the finished stacks. If there are none of those and the hand
// is empty, everything is shuffled and dealt again, with as many cards in each pile as before, so a game always goes on to a winner.
function fill(g, below) {
  const hand = g.hands[g.turn], had = hand.length;
  while (hand.length < HAND) {
    if (!g.deck.length && g.done.length) { g.deck = shuffle(g.done, below); g.done = []; }
    if (!g.deck.length) break;
    hand.push(g.deck.pop());
  }
  g.drew = hand.length - had;
  if (!hand.length) {
    const all = shuffle(Array.from({ length: DECK }, (_, i) => i), below);
    g.piles = g.piles.map((p) => all.splice(0, p.length));
    g.hands = [all.splice(0, HAND), all.splice(0, HAND)];
    g.mid = [[], [], [], []];
    g.sides = [[[], [], [], []], [[], [], [], []]];
    g.deck = all;
    g.fresh = true;
    g.drew = HAND;
  }
  return g;
}
// Call this at the start of a turn, and after a play that uses the last card in hand.
function draw(g, below) { g = copy(g); g.fresh = false; g.begun = true; return fill(g, below); }
const mustDraw = (g) => !g.over && (!g.begun || !g.hands[g.turn].length);

function take(g, id) {
  const where = find(g, id), p = g.turn;
  if (where.from === 'hand') g.hands[p] = g.hands[p].filter((x) => x !== id);
  else if (where.from === 'pile') g.piles[p].pop();
  else g.sides[p][where.at].pop();
}
// A card onto a middle stack. A stack that reaches the queen is finished and cleared away.
function play(g, id, stack) {
  if (g.over || !find(g, id) || !fits(rankOf(id), g.mid[stack].length)) throw new Error('That card can’t go there');
  g = copy(g);
  take(g, id);
  g.mid[stack].push(id);
  if (g.mid[stack].length === TOP) { g.done.push(...g.mid[stack]); g.mid[stack] = []; }
  if (!g.piles[g.turn].length) g.over = true;
  return g;
}
// A card from the hand onto one of your own side stacks. That ends the turn.
function putDown(g, id, side) {
  if (g.over || !g.hands[g.turn].includes(id)) throw new Error('That card can’t go there');
  g = copy(g);
  take(g, id);
  g.sides[g.turn][side].push(id);
  g.turn = 1 - g.turn;
  g.begun = false;
  g.drew = 0;
  g.fresh = false;
  return g;
}
const winner = (g) => (g.over ? (g.piles[0].length ? 1 : 0) : -1);

// True only for a game this file could have made, so a damaged save is never loaded.
function isWhole(g) {
  try {
    if (g.v !== 1 || !LEVELS.includes(g.level) || !SIZES.includes(g.size) || ![0, 1].includes(g.turn) || ![0, 1].includes(g.first) || typeof g.over !== 'boolean' || typeof g.begun !== 'boolean') return false;
    if (g.mid.length !== STACKS || g.piles.length !== 2 || g.hands.length !== 2 || g.sides.length !== 2 || g.sides.some((s) => s.length !== STACKS)) return false;
    const all = [].concat(g.deck, g.done, ...g.mid, ...g.piles, ...g.sides[0], ...g.sides[1], ...g.hands);
    if (all.length !== DECK || new Set(all).size !== DECK || !all.every((x) => Number.isInteger(x) && x >= 0 && x < DECK)) return false;
    if (g.mid.some((m) => m.length >= TOP || m.some((id, i) => !fits(rankOf(id), i)))) return false;
    if (g.hands.some((h) => h.length > HAND) || g.piles.some((p) => p.length > g.size) || g.done.length % TOP) return false;
    return g.over === g.piles.some((p) => !p.length) && !g.piles.every((p) => !p.length);
  } catch (e) { return false; }
}

/* The computer player */

// All that a player at the table could see: their own hand, both side stacks, the middle, and the top card of each pile.
// The computer and the hints choose from this and nothing else.
function seen(g, p = g.turn) {
  const side = (q) => ({ pile: rankOf(last(g.piles[q])), left: g.piles[q].length, sides: g.sides[q].map((s) => s.map(rankOf)), holds: g.hands[q].length });
  return { hand: g.hands[p].map(rankOf), mid: g.mid.map((m) => m.length), me: side(p), them: side(1 - p) };
}
const up = (h) => (h === TOP - 1 ? 0 : h + 1);

// Every position this turn can reach, each with the fewest kings spent on the way. A play that uses the pile's own card ends that line,
// because it turns over a card nobody has seen.
const LIMIT = 6000;
function lines(v) {
  const start = { hand: v.hand.slice().sort((a, b) => a - b), mid: v.mid, sides: v.me.sides, kings: 0, first: null, steps: 0, pile: false, uses: [] };
  const key = (s) => s.mid.slice().sort((a, b) => a - b) + '|' + s.hand + '|' + s.sides.map((x) => x.length) + '|' + s.pile;
  const found = new Map([[key(start), start]]);
  let edge = [start];
  while (edge.length && found.size < LIMIT) {
    const next = [];
    for (const s of edge) {
      if (s.pile || !s.hand.length) continue;
      const tried = new Set();
      const go = (rank, from, at) => {
        for (let i = 0; i < STACKS; i++) {
          if (!fits(rank, s.mid[i])) continue;
          const same = rank + from + at + ':' + s.mid[i];
          if (tried.has(same)) continue;
          tried.add(same);
          const mid = s.mid.slice(), step = { rank, from, at, stack: i, as: s.mid[i] };
          mid[i] = up(mid[i]);
          const hand = s.hand.slice();
          if (from === 'hand') hand.splice(hand.indexOf(rank), 1);
          const n = { hand, mid, sides: from === 'side' ? s.sides.map((x, j) => (j === at ? x.slice(0, -1) : x)) : s.sides, kings: s.kings + (rank === KING && from !== 'pile' ? 1 : 0), first: s.first || step, steps: s.steps + 1, pile: from === 'pile', uses: s.uses.concat(step) };
          const k = key(n), old = found.get(k);
          if (old && (old.kings < n.kings || (old.kings === n.kings && old.steps <= n.steps))) continue;
          found.set(k, n);
          next.push(n);
        }
      };
      go(v.me.pile, 'pile', 0);
      s.hand.forEach((r) => go(r, 'hand', 0));
      s.sides.forEach((x, j) => { if (x.length) go(last(x), 'side', j); });
    }
    edge = next;
  }
  found.delete(key(start));
  return { start, all: [...found.values()] };
}

// How likely the other side is to get their pile's card down next turn, from 0 to 1.
function danger(mid, them) {
  if (them.pile === KING) return 1;
  const tops = them.sides.filter((s) => s.length).map(last);
  let most = 0;
  for (const h of mid) {
    let chance = 1, n = h, used = 0;
    while (n !== them.pile && chance > 0.02) {
      if (tops.includes(n)) chance *= 1;
      else if (tops.includes(KING) && !used) { used = 1; chance *= 0.95; }
      else chance *= 0.42;
      n = up(n);
    }
    most = Math.max(most, chance);
  }
  return most;
}
// How far the middle is from this side's own pile card, counting only cards this side doesn't have.
function distance(mid, hand, sides, pile) {
  if (pile === KING) return 0;
  const tops = sides.filter((s) => s.length).map(last), have = hand.concat(tops).concat(sides.filter((s) => s.length > 1).map((s) => s[s.length - 2]));
  return Math.min(...mid.map((h) => { let d = 0, n = h; while (n !== pile) { d += have.includes(n) ? 0.35 : 1; n = up(n); } return d; }));
}
// How good it is to put this card on this side stack: higher is better. Going down by one, or matching, keeps a stack easy to use.
function restValue(rank, side, sides, pile) {
  let v = rank === KING ? -9 : rank === 0 ? -5 : 0.06 * rank;
  if (!side.length) return v - 0.3 - (sides.filter((s) => !s.length).length === 1 ? 0.5 : 0);
  const top = last(side);
  if (top === KING) return v - 5;
  if (rank === KING) return v;
  if (top === rank) return v + 1.3;
  if (top === rank + 1) return v + 1.6;
  if (top > rank) return v + 0.4 - 0.18 * (top - rank);
  return v - 1.2 - 0.1 * (rank - top) - (top < pile ? 0.5 : 0) - 0.15 * Math.min(4, side.length);
}
function bestRest(hand, sides, pile) {
  let best = null;
  hand.forEach((rank) => sides.forEach((side, at) => {
    const v = restValue(rank, side, sides, pile);
    if (!best || v > best.v) best = { rank, at, v };
  }));
  return best;
}

// One step: { play: true, rank, from, at, stack, why } or { play: false, rank, at, why }.
// Hard looks at what the other side needs and holds cards back. Medium only looks after itself. Easy misses things.
function choose(v, level, chance) {
  const slip = level === 'easy' ? 0.4 : level === 'medium' ? 0.08 : 0;
  if (level === 'easy') return simple(v, slip, chance);
  const { start, all } = lines(v), careful = level === 'hard';
  const cost = (s) => s.kings * 3 + s.steps * 0.02 + s.uses.filter((u) => u.from === 'hand' && u.rank !== KING).length * -0.15;
  const pick = (s, why) => ({ play: true, ...s.first, why, line: s.uses });
  const lowest = (list, f) => list.reduce((a, b) => (f(b) < f(a) ? b : a));
  const home = all.filter((s) => s.pile);
  if (home.length && chance() >= slip) return pick(lowest(home, cost), 'pile');
  const worry = (s) => (careful ? danger(s.mid, v.them) * (v.them.left <= 3 ? 16 : 9) : 0);
  const rate = (s) => {
    const rest = s.hand.length ? bestRest(s.hand, s.sides, v.me.pile).v : 2;
    return -s.kings * 3.2 + (v.hand.length - s.hand.length) * 1.1 + (s.hand.length ? 0 : 5) + rest - distance(s.mid, s.hand, s.sides, v.me.pile) * 0.9 - (s.hand.length ? worry(s) : 0)
      + s.sides.reduce((n, x, j) => n + (v.me.sides[j].length - x.length) * 0.35 + (x.length ? 0 : 0.4), 0);
  };
  const stay = rate(start), options = all.filter((s) => !s.pile);
  if (options.length) {
    const top = lowest(options, (s) => -rate(s));
    if (rate(top) > stay + 0.05) return pick(top, top.hand.length ? (distance(top.mid, top.hand, top.sides, v.me.pile) < distance(start.mid, start.hand, start.sides, v.me.pile) - 0.5 ? 'nearer' : 'clear') : 'empty');
  }
  const rest = bestRest(v.hand, v.me.sides, v.me.pile);
  // Did it hold a card back to keep the other side waiting?
  const held = careful && options.some((s) => s.kings === 0 && rate(s) + worry(s) > stay + worry(start) + 0.05);
  return { play: false, rank: rest.rank, at: rest.at, why: held ? 'hold' : 'rest' };
}
// The easy player only looks at the cards in front of it, and doesn't always see them all.
function simple(v, slip, chance) {
  const at = (rank) => v.mid.findIndex((h) => fits(rank, h));
  if (at(v.me.pile) >= 0) return { play: true, rank: v.me.pile, from: 'pile', at: 0, stack: at(v.me.pile), why: 'pile' };
  const plain = v.hand.filter((r) => r !== KING && at(r) >= 0);
  if (plain.length && chance() >= slip * 0.75) return { play: true, rank: plain[0], from: 'hand', at: 0, stack: at(plain[0]), why: 'clear' };
  const j = v.me.sides.findIndex((s) => s.length && last(s) !== KING && at(last(s)) >= 0);
  if (j >= 0 && chance() >= slip) return { play: true, rank: last(v.me.sides[j]), from: 'side', at: j, stack: at(last(v.me.sides[j])), why: 'clear' };
  // A king goes down when it leads straight to the pile's card.
  const by = v.mid.findIndex((h) => up(h) === v.me.pile);
  if (by >= 0 && v.hand.includes(KING) && chance() >= slip) return { play: true, rank: KING, from: 'hand', at: 0, stack: by, why: 'nearer' };
  const rest = bestRest(v.hand, v.me.sides, v.me.pile);
  if (chance() >= slip) return { play: false, rank: rest.rank, at: rest.at, why: 'rest' };
  const loose = v.hand.filter((r) => r !== KING), any = loose.length ? loose : v.hand;
  return { play: false, rank: any[Math.floor(chance() * any.length)], at: Math.floor(chance() * STACKS), why: 'rest' };
}
// The card on the table that a choice means.
function cardFor(g, c) {
  const p = g.turn;
  if (c.play && c.from === 'pile') return last(g.piles[p]);
  if (c.play && c.from === 'side') return last(g.sides[p][c.at]);
  return g.hands[p].find((id) => rankOf(id) === c.rank);
}

return { DECK, HAND, STACKS, TOP, KING, SIZES, LEVELS, rankOf, suitOf, isWild, nameOf, last, newGame, fits, spots, find, canPlay, draw, mustDraw, play, putDown, winner, isWhole, seen, choose, cardFor };
})();
if (typeof module !== 'undefined') module.exports = Rules;
