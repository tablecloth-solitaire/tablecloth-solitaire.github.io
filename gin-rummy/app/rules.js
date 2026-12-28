// The rules of gin rummy, the scoring and the computer player. Nothing here draws anything.
// A card is a number from 0 to 51: thirteen spades, then hearts, clubs and diamonds, each from ace to king.
const Rules = (() => {
const KNOCK = 10, GIN = 25, UNDERCUT = 25, TARGET = 100;
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const LEVELS = ['easy', 'medium', 'hard'];
const suitOf = (id) => Math.floor(id / 13);
const rankOf = (id) => id % 13;
const pointsOf = (id) => Math.min(10, rankOf(id) + 1);
const total = (ids) => ids.reduce((n, id) => n + pointsOf(id), 0);
const nameOf = (id) => RANKS[rankOf(id)] + ' of ' + SUITS[suitOf(id)];
const without = (ids, id) => ids.filter((x) => x !== id);
const byRank = (a, b) => rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b);
const isSet = (meld) => rankOf(meld[0]) === rankOf(meld[1]);

/* Sets and runs */

// Every set and run that can be made from these cards, overlapping ones included.
function allMelds(ids) {
  const has = new Set(ids), out = [];
  for (let r = 0; r < 13; r++) {
    const same = [r, r + 13, r + 26, r + 39].filter((id) => has.has(id));
    if (same.length >= 3) out.push(same);
    if (same.length === 4) same.forEach((id) => out.push(without(same, id)));
  }
  for (const id of ids) {
    const run = [id];
    while (rankOf(run[run.length - 1]) < 12 && has.has(run[run.length - 1] + 1)) {
      run.push(run[run.length - 1] + 1);
      if (run.length >= 3) out.push(run.slice());
    }
  }
  return out;
}
// Calls visit once for every way of putting some of the cards into sets and runs that share no card.
function eachGrouping(ids, visit) {
  const place = new Map(ids.map((id, i) => [id, i]));
  const melds = allMelds(ids).map((cards) => ({ cards, mask: cards.reduce((m, id) => m | (1 << place.get(id)), 0) }));
  const chosen = [];
  const go = (from, used) => {
    visit(chosen, used);
    for (let i = from; i < melds.length; i++) {
      if (melds[i].mask & used) continue;
      chosen.push(melds[i].cards);
      go(i + 1, used | melds[i].mask);
      chosen.pop();
    }
  };
  go(0, 0);
}
// How many of the cards that aren't in the hand could be added to these sets and runs.
function openEnds(melds, hand) {
  const fits = new Set();
  for (const meld of melds) for (const id of extensions(meld)) if (!hand.includes(id)) fits.add(id);
  return fits.size;
}
function extensions(meld) {
  if (isSet(meld)) return [0, 1, 2, 3].map((s) => s * 13 + rankOf(meld[0])).filter((id) => !meld.includes(id));
  const lo = meld[0], hi = meld[meld.length - 1];
  return (rankOf(lo) > 0 ? [lo - 1] : []).concat(rankOf(hi) < 12 ? [hi + 1] : []);
}
// The grouping that leaves the fewest points over. Between equals, the one that gives the other player least to add to.
function group(ids) {
  let best = null;
  eachGrouping(ids, (melds, used) => {
    let points = 0;
    for (let i = 0; i < ids.length; i++) if (!(used & (1 << i))) points += pointsOf(ids[i]);
    if (best && points > best.points) return;
    const ends = openEnds(melds, ids);
    if (!best || points < best.points || ends < best.ends) best = { points, ends, used, melds: melds.map((m) => m.slice()) };
  });
  return { melds: best.melds, loose: ids.filter((id, i) => !(best.used & (1 << i))).sort(byRank), points: best.points };
}
// Just the points left over, for the computer, which asks this thousands of times.
function points(ids) {
  let best = Infinity;
  eachGrouping(ids, (melds, used) => {
    let n = 0;
    for (let i = 0; i < ids.length; i++) if (!(used & (1 << i))) n += pointsOf(ids[i]);
    if (n < best) best = n;
  });
  return best;
}
// The other player's hand after a knock: grouped, with loose cards added to the knocker's sets and runs where they fit.
function layOff(ids, knockerMelds) {
  let best = null;
  eachGrouping(ids, (melds, used) => {
    let loose = ids.filter((id, i) => !(used & (1 << i)));
    const table = knockerMelds.map((m) => m.slice());
    const added = [];
    // Runs first: a card added to a run can make room for the next one, and a card added to a set never does.
    for (let again = true; again;) {
      again = false;
      for (const runs of [true, false]) {
        for (const id of loose) {
          const on = table.findIndex((m) => isSet(m) !== runs && extensions(m).includes(id));
          if (on < 0) continue;
          table[on].push(id);
          if (runs) table[on].sort((a, b) => a - b);
          added.push({ id, on });
          loose = without(loose, id);
          again = true;
          break;
        }
        if (again) break;
      }
    }
    const left = total(loose);
    if (!best || left < best.points || (left === best.points && added.length < best.added.length)) {
      best = { points: left, melds: melds.map((m) => m.slice()), loose: loose.sort(byRank), added };
    }
  });
  return best;
}

/* The game. Player 0 is the person and player 1 is the computer. Every step returns a new game. */

const copy = (g) => JSON.parse(JSON.stringify(g));
function shuffled(below) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = below(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
}
// below(n) gives a fair random whole number from 0 up to n - 1.
function newGame(level, below) {
  return dealHand({ level, scores: [0, 0], won: [0, 0], dealer: below(2) }, below);
}
function dealHand(g, below) {
  const deck = shuffled(below), hands = [[], []];
  for (let i = 0; i < 20; i++) hands[(i + 1 + g.dealer) % 2].push(deck.pop());
  return {
    level: g.level, scores: g.scores.slice(), won: g.won.slice(), dealer: g.dealer,
    deck, pile: [deck.pop()], hands,
    turn: 1 - g.dealer, phase: 'first', passes: 0,
    took: null,          // the card just picked up from the pile, which can't go straight back
    drew: null,          // the card just drawn, from either place
    shown: [[], []],     // cards each player was seen to pick up from the pile and still holds
    left: [[], []],      // cards each player was offered and didn't take
    result: null,
  };
}
const nextHand = (g, below) => dealHand({ ...g, dealer: g.result && g.result.kind === 'none' ? g.dealer : 1 - g.dealer }, below);

const canTakePile = (g) => (g.phase === 'first' || (g.phase === 'draw' && g.passes < 2)) && g.pile.length > 0;
const canTakeDeck = (g) => g.phase === 'draw';
const canPass = (g) => g.phase === 'first';
const canDiscard = (g, id) => g.phase === 'discard' && g.hands[g.turn].includes(id) && id !== g.took;
const canKnock = (g, id) => canDiscard(g, id) && points(without(g.hands[g.turn], id)) <= KNOCK;

function pass(g) {
  if (!canPass(g)) throw new Error('No passing now');
  const n = copy(g);
  n.left[n.turn].push(n.pile[n.pile.length - 1]);
  n.passes++;
  n.turn = 1 - n.turn;
  if (n.passes === 2) n.phase = 'draw'; // both said no, so the first player has to use the deck
  return n;
}
function takePile(g) {
  if (!canTakePile(g)) throw new Error('The pile can’t be used now');
  const n = copy(g), id = n.pile.pop();
  n.hands[n.turn].push(id);
  n.shown[n.turn].push(id);
  n.took = n.drew = id;
  n.phase = 'discard';
  n.passes = 0;
  return n;
}
function takeDeck(g) {
  if (!canTakeDeck(g)) throw new Error('The deck can’t be used now');
  const n = copy(g), id = n.deck.pop();
  if (n.pile.length && n.passes < 2) n.left[n.turn].push(n.pile[n.pile.length - 1]);
  n.hands[n.turn].push(id);
  n.took = null;
  n.drew = id;
  n.phase = 'discard';
  n.passes = 0;
  return n;
}
function putDown(g, id) {
  const n = copy(g), me = n.turn;
  n.hands[me] = without(n.hands[me], id);
  n.shown[me] = without(n.shown[me], id);
  n.pile.push(id);
  n.took = n.drew = null;
  return n;
}
function discard(g, id) {
  if (!canDiscard(g, id)) throw new Error('That card can’t be thrown away');
  const n = putDown(g, id);
  // With two cards left in the deck nobody scores, and the same dealer deals again.
  if (n.deck.length <= 2) { n.phase = 'over'; n.result = { kind: 'none' }; return n; }
  n.turn = 1 - n.turn;
  n.phase = 'draw';
  return n;
}
function knock(g, id) {
  if (!canKnock(g, id)) throw new Error('Too many points to knock');
  const by = g.turn, n = putDown(g, id);
  const mine = group(n.hands[by]);
  const gin = mine.points === 0;
  const theirs = gin ? { ...group(n.hands[1 - by]), added: [] } : layOff(n.hands[1 - by], mine.melds);
  n.phase = 'over';
  n.result = { by, ...settle(by, mine.points, theirs.points), sides: by === 0 ? [mine, theirs] : [theirs, mine] };
  n.scores[n.result.winner] += n.result.points;
  n.won[n.result.winner]++;
  return n;
}
// Who scores, and how much, from the points each player has left over.
function settle(by, knocker, other) {
  if (knocker === 0) return { kind: 'gin', winner: by, bonus: GIN, difference: other, points: GIN + other };
  if (other <= knocker) return { kind: 'undercut', winner: 1 - by, bonus: UNDERCUT, difference: knocker - other, points: UNDERCUT + knocker - other };
  return { kind: 'knock', winner: by, bonus: 0, difference: other - knocker, points: other - knocker };
}
const champion = (g) => g.scores.findIndex((n) => n >= TARGET);

/* The computer player. It is only ever given what seen() returns, so it can't look at your cards or at the deck. */

function seen(g, who) {
  const other = 1 - who;
  return {
    hand: g.hands[who].slice(), pile: g.pile.slice(), took: g.took, phase: g.phase,
    canPile: canTakePile(g), canDeck: canTakeDeck(g),
    shown: g.shown[other].slice(), left: g.left[other].slice(),
    deckCount: g.deck.length,
  };
}
const STYLE = {
  // hope: how much a near miss is worth. danger: how much to mind helping you. slip: how often it picks carelessly.
  // early and late: the most points it will knock with, in the first half of the deck and after that.
  easy: { hope: 0, danger: 0, slip: 0.45, early: 3, late: 0 },
  medium: { hope: 0.7, danger: 0, slip: 0.08, early: 10, late: 10 },
  hard: { hope: 4, danger: 9, slip: 0, early: 10, late: 6 },
};
const hidden = (view) => {
  const known = new Set(view.hand.concat(view.pile, view.shown));
  return Array.from({ length: 52 }, (_, i) => i).filter((id) => !known.has(id));
};
// How good ten cards are, lower being better: points left over, less some hope for cards that nearly make a group.
function worth(ids, unknown, hope) {
  if (!hope) return points(ids);
  const { loose, points: n } = group(ids);
  if (!loose.length) return n;
  const has = new Set(ids), free = new Set(loose);
  let gain = 0;
  for (const u of unknown) {
    const r = rankOf(u), used = new Set();
    const same = [r, r + 13, r + 26, r + 39].filter((id) => free.has(id));
    if (same.length >= 2) same.forEach((id) => used.add(id));
    for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
      if (r + a < 0 || r + b > 12 || !has.has(u + a) || !has.has(u + b)) continue;
      if (free.has(u + a)) used.add(u + a);
      if (free.has(u + b)) used.add(u + b);
    }
    for (const id of used) gain += pointsOf(id);
  }
  return n - hope * gain / Math.max(1, unknown.length);
}
// How likely a card is to help the other player, from 0 up, using only the cards that have been seen.
function risk(id, view, unknown) {
  const maybe = new Set(unknown), sure = new Set(view.shown), r = rankOf(id);
  const odds = (x) => (sure.has(x) ? 1 : maybe.has(x) ? 0.26 : 0);
  let n = 0;
  const same = [r, r + 13, r + 26, r + 39].filter((x) => x !== id);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) n += odds(same[a]) * odds(same[b]);
  for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) if (r + a >= 0 && r + b <= 12) n += odds(id + a) * odds(id + b);
  // They were offered one like this before and left it.
  if (view.left.some((x) => rankOf(x) === r)) n *= 0.6;
  return n;
}
// The best card to throw away from eleven, and how good the ten that stay are.
function bestDiscard(view, hand, style, banned, unknown) {
  let best = null;
  for (const id of hand) {
    if (id === banned) continue;
    const kept = without(hand, id);
    let cost = worth(kept, unknown, style.hope) - pointsOf(id) / 1000;
    if (style.danger) cost += style.danger * risk(id, view, unknown);
    if (!best || cost < best.cost) best = { id, cost };
  }
  return best;
}
const willKnock = (view, style) => (view.deckCount > 14 ? style.early : style.late);
// chance() gives a number from 0 up to 1. Only the easy and medium players use it, to slip up now and then.
function chooseDraw(view, level, chance) {
  const style = STYLE[level], no = view.canDeck ? 'deck' : 'pass';
  if (!view.canPile) return 'deck';
  const top = view.pile[view.pile.length - 1], more = view.hand.concat(top);
  const best = Math.min(...view.hand.map((id) => points(without(more, id))));
  if (best <= willKnock(view, style)) return 'pile';
  const now = points(view.hand);
  const helps = view.hand.some((id) => { const kept = without(more, id); return points(kept) === best && group(kept).melds.some((m) => m.includes(top)); });
  return helps && best < now && !(style.slip && chance() < style.slip / 2) ? 'pile' : no;
}
function chooseDiscard(view, level, chance) {
  const style = STYLE[level], unknown = hidden(view), options = view.hand.filter((id) => id !== view.took);
  const low = Math.min(...options.map((id) => points(without(view.hand, id))));
  if (low <= willKnock(view, style)) {
    // Knocking. Of the cards that leave the fewest points, throw the one that groups best.
    const id = options.filter((x) => points(without(view.hand, x)) === low).sort((a, b) => pointsOf(b) - pointsOf(a))[0];
    return { id, knock: true };
  }
  if (style.slip && chance() < style.slip) {
    const loose = group(view.hand).loose.filter((id) => id !== view.took).sort((a, b) => pointsOf(b) - pointsOf(a));
    if (loose.length) return { id: loose[Math.floor(chance() * Math.min(4, loose.length))], knock: false };
  }
  return { id: bestDiscard(view, view.hand, style, view.took, unknown).id, knock: false };
}

// Is this a game that can be carried on with? Used on whatever comes out of the browser's storage.
function isWhole(g) {
  try {
    const cards = g.deck.concat(g.pile, g.hands[0], g.hands[1]);
    const sizes = g.hands.map((h) => h.length), pair = (x) => Array.isArray(x) && x.length === 2;
    return cards.length === 52 && new Set(cards).size === 52 && cards.every((id) => Number.isInteger(id) && id >= 0 && id < 52)
      && LEVELS.includes(g.level) && ['first', 'draw', 'discard', 'over'].includes(g.phase) && [0, 1].includes(g.turn) && [0, 1].includes(g.dealer)
      && pair(g.scores) && pair(g.won) && g.scores.concat(g.won).every((n) => Number.isInteger(n) && n >= 0)
      && pair(g.shown) && pair(g.left) && Number.isInteger(g.passes)
      && sizes[1 - g.turn] === 10 && sizes[g.turn] === (g.phase === 'discard' ? 11 : 10)
      && (g.phase !== 'over' || (!!g.result && (g.result.kind === 'none' || g.result.sides.length === 2)));
  } catch (e) { return false; }
}

return { KNOCK, GIN, UNDERCUT, TARGET, LEVELS, STYLE, suitOf, rankOf, pointsOf, total, nameOf, byRank, isSet, without, allMelds, group, points, layOff, extensions,
  newGame, nextHand, dealHand, pass, takePile, takeDeck, discard, knock, settle, champion, canPass, canTakePile, canTakeDeck, canDiscard, canKnock,
  seen, chooseDraw, chooseDiscard, isWhole };
})();
if (typeof module !== 'undefined') module.exports = Rules;
