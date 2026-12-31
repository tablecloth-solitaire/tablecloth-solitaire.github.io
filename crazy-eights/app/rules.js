// The rules of Crazy Eights, the scoring and the computer players. Nothing here draws anything.
// One regular deck. A card is a number from 0 to 51: thirteen spades, then hearts, clubs and diamonds, each from ace to king.
const Rules = (() => {
const DECK = 52, EIGHT = 7, ACE = 0, TWO = 1, QUEEN = 11;
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const LEVELS = ['easy', 'medium', 'hard'];
const suitOf = (id) => Math.floor(id / 13);
const rankOf = (id) => id % 13;
const isEight = (id) => rankOf(id) === EIGHT;
const nameOf = (id) => RANKS[rankOf(id)] + ' of ' + SUITS[suitOf(id)];
const pointsOf = (id) => (isEight(id) ? 50 : Math.min(10, rankOf(id) + 1));
const total = (ids) => ids.reduce((n, id) => n + pointsOf(id), 0);
const last = (list) => list[list.length - 1];
const bySuit = (a, b) => isEight(a) - isEight(b) || suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b);
const byRank = (a, b) => isEight(a) - isEight(b) || rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b);
const targetOf = (players) => 50 * players;
const dealOf = (players) => (players === 2 ? 7 : 5);

function shuffle(ids, below) {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// below(n) gives a fair whole number from 0 to n - 1. Player 0 is the person. The end of the deck list is its top.
function dealHand(g, below) {
  const n = g.players, deck = shuffle(Array.from({ length: DECK }, (_, i) => i), below);
  const hands = Array.from({ length: n }, () => deck.splice(-dealOf(n)));
  // An eight can't start the pile. It goes back into the middle of the deck.
  while (isEight(last(deck))) deck.splice(Math.floor(deck.length / 2), 0, deck.pop());
  const top = deck.pop();
  return { ...g, hands, deck, pile: [top], suit: suitOf(top), owed: 0, drew: 0, passes: 0, dir: 1, turn: (g.dealer + 1) % n, clues: Array.from({ length: n }, () => []), shuffled: false, skipped: null, result: null };
}
function newGame({ level, players, twos, queens, aces }, below) {
  return dealHand({ v: 1, level, players, twos: !!twos, queens: !!queens, aces: !!aces, dealer: below(players), hand: 0, scores: Array.from({ length: players }, () => []) }, below);
}
const nextHand = (g, below) => dealHand({ ...g, dealer: (g.dealer + 1) % g.players, hand: g.hand + 1 }, below);
const totals = (g) => g.scores.map((s) => s.reduce((a, b) => a + b, 0));
// Who has won the whole game, or null while it goes on. A tie at the top means one more hand.
function champion(g) {
  if (!g.result) return null;
  const t = totals(g), most = Math.max(...t);
  return most >= targetOf(g.players) && t.filter((x) => x === most).length === 1 ? t.indexOf(most) : null;
}

/* A turn. Everything here gives back a new game and leaves the old one alone, so a step can be taken back. */

// What a card has to match: the suit in force, or the number on the pile. After a two that's still to be answered, only another two will do.
function fits(v, id) {
  if (v.owed) return rankOf(id) === TWO;
  return isEight(id) || suitOf(id) === v.suit || (rankOf(id) === v.rank);
}
const view = (g) => ({ owed: g.owed, suit: g.suit, rank: rankOf(last(g.pile)) });
const canPlay = (g, id) => !g.result && fits(view(g), id);
const playable = (g) => (g.result ? [] : g.hands[g.turn].filter((id) => canPlay(g, id)));
// How many cards could still be drawn: the deck, and what's under the top card, which is shuffled again when the deck runs out.
const left = (g) => g.deck.length + g.pile.length - 1;
const canDraw = (g) => !g.result && left(g) > 0;
const mustPass = (g) => !g.result && !left(g) && !playable(g).length;

function close(g, winner) {
  const points = g.hands.map(total);
  let gain = 0;
  if (winner !== null) gain = points.reduce((a, b) => a + b, 0);
  else {
    // Nobody can move: the lowest hand collects the difference from each of the others.
    const low = Math.min(...points);
    if (points.filter((p) => p === low).length === 1) { winner = points.indexOf(low); gain = points.reduce((a, p) => a + p - low, 0); }
  }
  const out = g.hands.some((h) => !h.length);
  return { ...g, result: { winner, gain, points, out }, scores: g.scores.map((s, p) => s.concat(p === winner ? gain : 0)) };
}
// Whose turn it is some steps on, going the way play is going round.
const after = (g, p, step) => (p + g.dir * step + 2 * g.players) % g.players;
// An ace turns play around, but only with three or more players.
const turnsBack = (g, id) => g.aces && g.players > 2 && rankOf(id) === ACE;
function play(g, id, suit) {
  const p = g.turn;
  if (!g.hands[p].includes(id) || !canPlay(g, id)) throw new Error('That card can’t be played');
  if (isEight(id) && !(suit >= 0 && suit < 4)) throw new Error('An eight needs a suit');
  const hands = g.hands.map((h, q) => (q === p ? h.filter((x) => x !== id) : h));
  let next = { ...g, hands, pile: g.pile.concat(id), suit: isEight(id) ? suit : suitOf(id), drew: 0, passes: 0, shuffled: false, skipped: null };
  if (!hands[p].length) return close(next, p); // a last card has no other effect
  let step = 1;
  if (turnsBack(g, id)) next.dir = -g.dir;
  if (g.twos && rankOf(id) === TWO) next.owed = g.owed + 2;
  if (g.queens && rankOf(id) === QUEEN) { step = 2; next.skipped = after(next, p, 1); }
  next.turn = after(next, p, step);
  return next;
}
// One card from the deck. It says nothing about whose turn is next.
function pull(g, below) {
  let { deck, pile, shuffled } = g;
  if (!deck.length) { deck = shuffle(pile.slice(0, -1), below); pile = pile.slice(-1); shuffled = true; }
  return { ...g, pile, shuffled, deck: deck.slice(0, -1), hands: g.hands.map((h, p) => (p === g.turn ? h.concat(last(deck)) : h)), drew: g.drew + 1, passes: 0 };
}
function draw(g, below) {
  if (g.owed || !canDraw(g)) throw new Error('No card to draw');
  // Drawing with nothing to play tells the table what this player didn't have.
  const clue = playable(g).length ? null : { suit: g.suit, rank: rankOf(last(g.pile)), kept: g.hands[g.turn].length };
  const next = pull({ ...g, shuffled: g.drew ? g.shuffled : false }, below);
  return clue ? { ...next, clues: g.clues.map((c, p) => (p === g.turn ? [clue] : c)) } : next;
}
// The cards owed after a two. They end the turn.
function pay(g, below) {
  if (!g.owed || g.result) throw new Error('Nothing is owed');
  let next = { ...g, shuffled: false };
  for (let i = 0; i < g.owed && left(next) > 0; i++) next = pull(next, below);
  return { ...next, owed: 0, drew: 0, skipped: null, turn: after(g, g.turn, 1) };
}
function pass(g) {
  if (!mustPass(g) || g.owed) throw new Error('You can still move');
  const next = { ...g, passes: g.passes + 1, drew: 0, skipped: null, turn: after(g, g.turn, 1) };
  return next.passes >= g.players ? close(next, null) : next;
}

// True only for a game this file could have made, so a damaged save is never loaded.
function isWhole(g) {
  try {
    const n = g.players, whole = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    if (g.v !== 1 || !LEVELS.includes(g.level) || !whole(n, 2, 4) || !whole(g.turn, 0, n - 1) || !whole(g.dealer, 0, n - 1) || !whole(g.suit, 0, 3) || typeof g.twos !== 'boolean' || typeof g.queens !== 'boolean' || typeof g.aces !== 'boolean' || ![1, -1].includes(g.dir)) return false;
    if (!whole(g.owed, 0, 8) || g.owed % 2 || (g.owed && !g.twos) || !whole(g.hand, 0, 999) || !whole(g.drew, 0, DECK) || !whole(g.passes, 0, n)) return false;
    if (g.hands.length !== n || g.scores.length !== n || g.clues.length !== n || !g.clues.every((c) => Array.isArray(c) && c.length < 2) || !g.pile.length) return false;
    const all = [].concat(g.deck, g.pile, ...g.hands);
    if (all.length !== DECK || new Set(all).size !== DECK || !all.every((x) => whole(x, 0, DECK - 1))) return false;
    if (!isEight(last(g.pile)) && g.suit !== suitOf(last(g.pile))) return false;
    if (!g.scores.every((s) => s.length === g.hand + (g.result ? 1 : 0) && s.every((x) => whole(x, 0, 999)))) return false;
    return g.result ? g.result.points.length === n && whole(g.result.gain, 0, 999) && (g.result.winner === null || whole(g.result.winner, 0, n - 1)) : g.hands.every((h) => h.length);
  } catch (e) { return false; }
}

/* The computer players */

// All that a player at the table could see: their own hand, how many cards each of the others holds, the cards played since the last
// shuffle, and who had to draw on what. The computer and the hints choose from this and nothing else.
function seen(g, p = g.turn) {
  return { me: p, hand: g.hands[p].slice(), counts: g.hands.map((h) => h.length), pile: g.pile.slice(), deck: g.deck.length, suit: g.suit, rank: rankOf(last(g.pile)), owed: g.owed, players: g.players, twos: g.twos, queens: g.queens, aces: g.aces, dir: g.dir, clues: g.clues, drew: g.drew };
}
const countSuits = (hand) => [0, 1, 2, 3].map((s) => hand.filter((id) => !isEight(id) && suitOf(id) === s).length);
const skips = (v, id) => v.queens && rankOf(id) === QUEEN;
// The suit you'd want to ask for: the one with most cards, then the one with most points.
function bestSuit(hand) {
  const n = countSuits(hand);
  const worth = (s) => n[s] * 100 + total(hand.filter((id) => !isEight(id) && suitOf(id) === s));
  return [0, 1, 2, 3].reduce((a, s) => (worth(s) > worth(a) ? s : a), 0);
}
// A steady player: gets rid of points, keeps eights for when they're needed, and stays in a suit it has more of.
function steady(v) {
  const ok = v.hand.filter((id) => fits(v, id));
  if (!ok.length) return null;
  const plain = ok.filter((id) => !isEight(id)), low = Math.min(...v.counts.filter((_, p) => p !== v.me));
  if (!plain.length || (low <= 1 && ok.length > plain.length && v.hand.length > 2)) {
    const id = ok.find(isEight);
    if (id !== undefined) return { id, suit: bestSuit(v.hand.filter((x) => x !== id)) };
  }
  const after = (id) => countSuits(v.hand.filter((x) => x !== id))[suitOf(id)];
  const worth = (id) => pointsOf(id) + 3 * after(id) + (skips(v, id) ? 8 : 0) + (v.twos && rankOf(id) === TWO ? 8 : 0);
  return { id: plain.reduce((a, b) => (worth(b) > worth(a) ? b : a)) };
}
const move = (id, suit) => (suit === undefined ? { id } : { id, suit });

// The hard player deals the cards it can't see at random, many times over, plays each deal out, and picks what does best.
function deals(v, below) {
  const known = new Set(v.hand.concat(v.pile)), unseen = shuffle(Array.from({ length: DECK }, (_, i) => i).filter((id) => !known.has(id)), below);
  const hands = v.counts.map((n, p) => {
    if (p === v.me) return v.hand.slice();
    const c = v.clues[p][0], hand = [];
    // Someone who had to draw had none of that suit, that number or an eight among the cards they held on to.
    const kept = c && n >= c.kept ? c.kept - 1 : 0;
    for (let i = 0; i < unseen.length && hand.length < kept; i++) { const id = unseen[i]; if (!isEight(id) && suitOf(id) !== c.suit && rankOf(id) !== c.rank) { hand.push(id); unseen.splice(i--, 1); } }
    while (hand.length < n) hand.push(unseen.pop());
    return hand;
  });
  return { v: 1, players: v.players, twos: v.twos, queens: v.queens, aces: v.aces, dir: v.dir, hands, deck: unseen, pile: v.pile, suit: v.suit, owed: v.owed, drew: v.drew, passes: 0, turn: v.me, clues: v.clues, scores: hands.map(() => []), result: null };
}
function playOut(g, me, below) {
  for (let i = 0; i < 160 && !g.result; i++) {
    if (g.owed) { const two = g.hands[g.turn].find((id) => rankOf(id) === TWO); g = two === undefined ? pay(g, below) : play(g, two); continue; }
    const m = steady({ ...view(g), hand: g.hands[g.turn], counts: g.hands.map((h) => h.length), me: g.turn, twos: g.twos, queens: g.queens });
    g = m ? play(g, m.id, m.suit) : canDraw(g) ? pull(g, below) : pass(g);
  }
  const points = g.hands.map(total);
  if (!g.result || g.result.winner === null) return -points[me];
  return g.result.winner === me ? g.result.gain : -points[me] - 0.35 * (g.result.gain - points[me]);
}
const DEALS = 60;
function careful(v, below) {
  const first = steady(v);
  if (!first || v.hand.length === 1) return first;
  const moves = [first], n = countSuits(v.hand);
  for (const id of v.hand.filter((x) => fits(v, x))) {
    if (!isEight(id)) { if (id !== first.id) moves.push(move(id)); }
    else [0, 1, 2, 3].forEach((s) => { if (n[s] && !(id === first.id && s === first.suit)) moves.push(move(id, s)); });
  }
  if (moves.length < 2) return first;
  const gains = moves.map(() => []);
  for (let i = 0; i < DEALS; i++) {
    const g = deals(v, below);
    let base = 0;
    moves.forEach((m, k) => { const x = playOut(play(g, m.id, m.suit), v.me, below); if (k) gains[k].push(x - base); else base = x; });
  }
  // Another card has to do clearly better than the steady choice, not better by luck.
  let best = first, most = 0;
  gains.forEach((list, k) => {
    if (!k) return;
    const mean = list.reduce((a, b) => a + b, 0) / DEALS, spread = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / DEALS / DEALS), sure = mean - spread;
    if (sure > most) { most = sure; best = moves[k]; }
  });
  return best;
}
// Easy plays any card that fits, often without thinking, and is careless with its eights.
function careless(v, below) {
  const ok = v.hand.filter((id) => fits(v, id));
  if (!ok.length) return null;
  const plain = ok.filter((id) => !isEight(id)), from = plain.length && below(3) ? plain : ok, id = from[below(from.length)];
  return isEight(id) ? move(id, below(3) ? bestSuit(v.hand.filter((x) => x !== id)) : below(4)) : move(id);
}
// The card to play, with a suit if it's an eight, or null when nothing fits.
// Medium plays the steady way, but not every time.
function choose(v, level, below) { return level === 'easy' || (level === 'medium' && below(4) === 0) ? careless(v, below) : level === 'medium' ? steady(v) : careful(v, below); }

return { DECK, RANKS, SUITS, LEVELS, EIGHT, ACE, TWO, QUEEN, turnsBack, suitOf, rankOf, isEight, nameOf, pointsOf, total, last, bySuit, byRank, targetOf, dealOf, newGame, nextHand, totals, champion, fits, canPlay, playable, left, canDraw, mustPass, play, draw, pay, pass, isWhole, seen, countSuits, bestSuit, choose };
})();
if (typeof module !== 'undefined') module.exports = Rules;
