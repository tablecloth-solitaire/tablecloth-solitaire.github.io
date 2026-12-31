// The rules of contract rummy, the scoring and the computer player. Nothing here draws anything.
// Two decks and four jokers. A card is a number from 0 to 107: 0 to 51 is one deck (thirteen spades, then hearts, clubs and
// diamonds, each from ace to king), 52 to 103 is the other, and 104 to 107 are the jokers.
const Rules = (() => {
const CARDS = 108;
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const LEVELS = ['easy', 'medium', 'hard'];
// What each round asks for. A set is written S and a run R, with how many cards it needs.
const GOALS = ['S3 R3', 'R3 R3', 'S4 R3', 'S3 S3 S3', 'S3 R5', 'R4 R4', 'S3 S3 R4'];
const DEAL = [8, 8, 9, 10, 10, 10, 10]; // how many cards each player gets in each round
const LENGTHS = { full: [0, 1, 2, 3, 4, 5, 6], short: [0, 2, 4, 6] };
const goalOf = (n) => GOALS[n].split(' ').map((t) => ({ kind: t[0] === 'S' ? 'set' : 'run', size: Number(t.slice(1)) }));

const isJoker = (id) => id >= 104;
const typeOf = (id) => (isJoker(id) ? 52 : id % 52);   // 0 to 51, the same for both copies, and 52 for a joker
const suitOf = (id) => Math.floor(typeOf(id) / 13);
const rankOf = (id) => typeOf(id) % 13;
const pointsOf = (id) => (isJoker(id) || rankOf(id) === 0 ? 15 : Math.min(10, rankOf(id) + 1));
const total = (ids) => ids.reduce((n, id) => n + pointsOf(id), 0);
const nameOf = (id) => (isJoker(id) ? 'joker' : RANKS[rankOf(id)] + ' of ' + SUITS[suitOf(id)]);
const without = (ids, id) => ids.filter((x) => x !== id);
const byRank = (a, b) => (isJoker(a) - isJoker(b)) || rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b) || a - b;
const bySuit = (a, b) => (isJoker(a) - isJoker(b)) || typeOf(a) - typeOf(b) || a - b;

/* Sets and runs on the table.
   A set: { kind: 'set', rank, cards }. A run: { kind: 'run', suit, low, cards }, where low is the place of its first card.
   Places go from 0 to 13: the ace is 0 below the 2 and 13 above the king, and one run can't use both. */

const topOf = (run) => run.low + run.cards.length - 1;
// The ends of a set or run where this card could go: 'high', 'low', or 'in' for a set.
function ends(group, id) {
  if (group.kind === 'set') return isJoker(id) || rankOf(id) === group.rank ? ['in'] : [];
  if (group.cards.length >= 13) return [];
  const is = (place) => place >= 0 && place <= 13 && (isJoker(id) || (suitOf(id) === group.suit && rankOf(id) === place % 13));
  return (is(topOf(group) + 1) ? ['high'] : []).concat(is(group.low - 1) ? ['low'] : []);
}
function grown(group, id, end) {
  if (!ends(group, id).includes(end)) throw new Error('That card doesn’t fit there');
  if (end === 'low') return { ...group, low: group.low - 1, cards: [id].concat(group.cards) };
  return { ...group, cards: group.cards.concat(id) };
}
// Every card that can be added to what's on the table, in an order that works, jokers last and where they let most others follow.
function allAdds(hand, table) {
  let left = hand.filter((id) => !isJoker(id)), jokers = hand.filter(isJoker);
  const groups = table.slice(), steps = [];
  const put = (id, on, end) => { groups[on] = grown(groups[on], id, end); steps.push({ id, on, end }); };
  const plain = () => {
    for (let again = true; again;) {
      again = false;
      // Runs first, because a card added to a run can make room for the next one.
      for (const kind of ['run', 'set']) for (const id of left) {
        const on = groups.findIndex((g) => g.kind === kind && ends(g, id).length);
        if (on < 0) continue;
        put(id, on, ends(groups[on], id)[0]);
        left = without(left, id);
        again = true;
        break;
      }
    }
  };
  plain();
  while (jokers.length && groups.length) {
    let best = null;
    groups.forEach((g, on) => ends(g, jokers[0]).forEach((end) => {
      const next = grown(g, jokers[0], end), gain = total(left.filter((id) => ends(next, id).length));
      if (!best || gain > best.gain) best = { on, end, gain };
    }));
    if (!best) break;
    put(jokers[0], best.on, best.end);
    jokers = jokers.slice(1);
    plain();
  }
  return steps;
}

/* Working toward what the round asks for. Every set or run laid down needs at least two real cards. */

// How many more cards a hand needs, at the least. counts has a number for each of the 52 types and, last, the jokers.
function away(counts, goal) {
  const jokers = counts[52], runs = goal.filter((g) => g.kind === 'run'), sets = goal.filter((g) => g.kind === 'set');
  let best = Infinity;
  const c = counts.slice();
  // Then the sets, from what the runs leave. The ones in one round are all the same size.
  const finish = (missing, thin) => {
    const n = new Array(13).fill(0);
    if (sets.length) for (let i = 0; i < 52; i++) n[i % 13] += c[i];
    const next = (left, from, m, t) => {
      if (Math.max(m - jokers, t) >= best) return;
      if (!left) { best = Math.max(m - jokers, t); return; }
      const { size } = sets[0];
      for (let r = from; r < 13; r++) {
        if (n[r] < 2) continue;
        // With a joker about, four of a number can be split into two sets.
        for (let real = Math.min(size, n[r]); real >= (jokers && n[r] > 3 ? 2 : Math.min(size, n[r])); real--) { n[r] -= real; next(left - 1, r, m + size - real, t); n[r] += real; }
      }
      next(0, 13, m + left * (size - 1), t + left); // nothing for the rest yet: any one card could start each
    };
    next(sets.length, 0, missing, thin);
  };
  const go = (i, missing, thin) => {
    if (Math.max(missing - jokers, thin) >= best) return;
    if (i === runs.length) return finish(missing, thin);
    const k = runs[i].size;
    for (let suit = 0; suit < 4; suit++) for (let low = 0; low <= 14 - k; low++) {
      const took = [];
      for (let p = low; p < low + k; p++) { const t = suit * 13 + p % 13; if (c[t]) took.push(t); }
      if (took.length < 2) continue;
      took.forEach((t) => c[t]--);
      go(i + 1, missing + k - took.length, thin);
      // Giving a card up to a set can pay off when jokers can fill the gap it leaves.
      if (jokers > 1 && took.length > 2 && sets.length) for (const t of took) { c[t]++; go(i + 1, missing + k - took.length + 1, thin); c[t]--; }
      took.forEach((t) => c[t]++);
    }
    go(i + 1, missing + k - 1, thin + 1); // nothing for this run yet: any one card could start it
  };
  go(0, 0, 0);
  return best;
}
function counted(ids) { const c = new Array(53).fill(0); for (const id of ids) c[typeOf(id)]++; return c; }

// The ways to use these cards toward the goal that need the fewest more. Each has one group for each part of the goal, in order:
// { kind, size, slots } where a slot holds a card or null, plus suit and low for a run or rank for a set.
function plans(ids, goal) {
  const need = away(counted(ids), goal), found = [], jokers = ids.filter(isJoker), order = goal.map((g, i) => i).sort((a, b) => (goal[a].kind === 'run' ? 0 : 1) - (goal[b].kind === 'run' ? 0 : 1));
  const groups = [];
  const go = (n, free, missing, thin) => {
    if (Math.max(missing - jokers.length, thin) > need || found.length >= 400) return;
    if (n === order.length) { found.push({ away: need, groups: groups.map((g) => ({ ...g, slots: g.slots.slice() })) }); return; }
    const i = order[n], { kind, size } = goal[i];
    const use = (slots, more) => {
      const real = slots.filter((x) => x !== null);
      groups[i] = { kind, size, slots, ...more };
      go(n + 1, free.filter((id) => !real.includes(id)), missing + size - Math.max(1, real.length), thin + Math.max(0, 2 - Math.max(1, real.length)));
    };
    if (kind === 'run') {
      for (let suit = 0; suit < 4; suit++) for (let low = 0; low <= 14 - size; low++) {
        const slots = Array.from({ length: size }, (_, p) => { const id = free.find((x) => typeOf(x) === suit * 13 + (low + p) % 13); return id === undefined ? null : id; });
        const real = slots.filter((x) => x !== null).length;
        if (real < 2) continue;
        use(slots, { suit, low });
        if (jokers.length > 1 && real > 2) slots.forEach((id, p) => { if (id !== null) use(slots.map((x, q) => (q === p ? null : x)), { suit, low }); });
      }
    } else {
      for (let rank = 0; rank < 13; rank++) {
        const same = free.filter((id) => rankOf(id) === rank), most = Math.min(size, same.length);
        for (let k = most; k >= 2 && (k === most || (jokers.length && same.length > 3)); k--) use(same.slice(0, k).concat(new Array(size - k).fill(null)), { rank });
      }
    }
    use(new Array(size).fill(null), {}); // nothing for this one yet
  };
  go(0, ids.filter((id) => !isJoker(id)), 0, 0);
  // Jokers fill the gaps that are left, in sets and runs that already have two real cards.
  for (const plan of found) {
    const spare = jokers.slice();
    for (const g of plan.groups.slice().sort((a, b) => gaps(a) - gaps(b))) {
      if (g.slots.filter((x) => x !== null).length < 2) continue;
      g.slots = g.slots.map((x) => (x === null && spare.length ? spare.shift() : x));
    }
    plan.left = ids.filter((id) => !plan.groups.some((g) => g.slots.includes(id)));
  }
  return found;
}
const gaps = (g) => g.slots.filter((x) => x === null).length;
// How many cards still out there would help this plan along. unseen(type) says how many of a type haven't been seen.
function openings(plan, unseen) {
  const fits = new Set();
  for (const g of plan.groups) {
    if (!gaps(g)) continue;
    if (g.kind === 'set') { if (g.rank !== undefined) for (let s = 0; s < 4; s++) fits.add(s * 13 + g.rank); continue; }
    if (g.suit === undefined) continue;
    const at = g.slots.map((x, p) => (x === null || isJoker(x) ? -1 : g.low + p)).filter((p) => p >= 0), lo = at[0], hi = at[at.length - 1];
    for (let p = Math.max(0, hi - g.size + 1); p <= Math.min(13, lo + g.size - 1); p++) if (!at.includes(p)) fits.add(g.suit * 13 + p % 13);
  }
  let n = 0;
  for (const t of fits) n += unseen(t);
  return n;
}
// The plan to show: fewest cards to go, then the most ways to get there, then what was already showing, then the lowest leftovers.
function bestPlan(ids, goal, unseen = () => 1, was = []) {
  let best = null;
  for (const plan of plans(ids, goal)) {
    const same = plan.groups.filter((g) => g.slots.some((x) => x !== null)).reduce((n, g) => n + g.slots.filter((x) => x !== null && was.includes(x)).length, 0);
    const worth = [openings(plan, unseen), same, -total(plan.left)];
    if (!best || worth.some((w, i) => w > best.worth[i] && worth.slice(0, i).every((v, j) => v === best.worth[j]))) best = { ...plan, worth };
  }
  return best;
}
const asGroup = (g, owner) => (g.kind === 'set' ? { kind: 'set', owner, rank: g.rank, cards: g.slots.slice() } : { kind: 'run', owner, suit: g.suit, low: g.low, cards: g.slots.slice() });
// The best way to lay this hand down, or null: the one that leaves the fewest points once everything that fits has been added.
function bestLay(hand, goal, table, owner) {
  if (away(counted(hand), goal) > 0) return null;
  let best = null;
  for (const plan of plans(hand, goal)) {
    const groups = plan.groups.map((g) => asGroup(g, owner));
    const added = allAdds(plan.left, table.concat(groups)).map((s) => s.id), left = plan.left.filter((id) => !added.includes(id));
    const cost = total(left) * 100 + left.length;
    if (!best || cost < best.cost) best = { groups, cost };
  }
  return best && best.groups;
}

/* The game. Player 0 is the person and player 1 is the computer. Every step returns a new game. */

const copy = (g) => JSON.parse(JSON.stringify(g));
function shuffled(below) {
  const deck = Array.from({ length: CARDS }, (_, i) => i);
  for (let i = CARDS - 1; i > 0; i--) { const j = below(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
}
// below(n) gives a fair random whole number from 0 up to n - 1.
function newGame(level, length, below) { return dealRound({ level, length, round: 0, scores: [[], []], dealer: below(2) }, below); }
function dealRound(g, below) {
  const deck = shuffled(below), hands = [[], []], size = DEAL[LENGTHS[g.length][g.round]];
  for (let i = 0; i < size * 2; i++) hands[(i + 1 + g.dealer) % 2].push(deck.pop());
  return {
    level: g.level, length: g.length, round: g.round, scores: copy(g.scores), dealer: g.dealer,
    deck, pile: [deck.pop()], hands, table: [], down: [false, false],
    turn: 1 - g.dealer, stage: 'draw',
    took: null,        // the card just picked up from the pile, which can't go straight back
    drew: null,        // the card just picked up, from either place
    shown: [[], []],   // cards each player was seen to pick up from the pile and still holds
    result: null,
  };
}
const nextRound = (g, below) => dealRound({ ...g, round: g.round + 1, dealer: 1 - g.dealer }, below);
const goalNow = (g) => goalOf(LENGTHS[g.length][g.round]);
const isLast = (g) => g.round === LENGTHS[g.length].length - 1;
const totals = (g) => g.scores.map((s) => s.reduce((a, b) => a + b, 0));

const canTake = (g) => g.stage === 'draw';
function take(g, from) {
  if (!canTake(g)) throw new Error('No card to take now');
  const n = copy(g), id = n[from].pop();
  n.hands[n.turn].push(id);
  if (from === 'pile') n.shown[n.turn].push(id);
  n.took = from === 'pile' ? id : null;
  n.drew = id;
  n.stage = 'play';
  return n;
}
const layFor = (g) => (g.stage === 'play' && !g.down[g.turn] ? bestLay(g.hands[g.turn], goalNow(g), g.table, g.turn) : null);
function layDown(g) {
  const groups = layFor(g);
  if (!groups) throw new Error('Not everything the round asks for is there yet');
  const n = copy(g), used = [].concat(...groups.map((x) => x.cards));
  n.table = n.table.concat(groups);
  n.down[n.turn] = true;
  return gone(n, used);
}
const canAdd = (g) => g.stage === 'play' && g.down[g.turn];
// The places on the table where one card could go now: a list of { on, end }.
const spots = (g, id) => (canAdd(g) && g.hands[g.turn].includes(id) ? [].concat(...g.table.map((x, on) => ends(x, id).map((end) => ({ on, end })))) : []);
const addable = (g) => (canAdd(g) ? allAdds(g.hands[g.turn], g.table) : []);
function add(g, id, on, end) {
  if (!canAdd(g) || !g.hands[g.turn].includes(id)) throw new Error('Nothing can be added now');
  const n = copy(g);
  n.table[on] = grown(n.table[on], id, end);
  return gone(n, [id]);
}
// Takes cards out of the hand of whoever's turn it is. An empty hand ends the round.
function gone(n, ids) {
  const me = n.turn;
  n.hands[me] = n.hands[me].filter((id) => !ids.includes(id));
  n.shown[me] = n.shown[me].filter((id) => !ids.includes(id));
  if (ids.includes(n.drew)) n.drew = null;
  if (ids.includes(n.took)) n.took = null;
  return n.hands[me].length ? n : finish(n, me);
}
function finish(n, out) {
  n.stage = 'over';
  n.took = n.drew = null;
  n.result = { out, points: n.hands.map(total) };
  n.result.points.forEach((p, i) => n.scores[i].push(p));
  return n;
}
const canDiscard = (g, id) => g.stage === 'play' && g.hands[g.turn].includes(id) && (id !== g.took || g.hands[g.turn].length === 1);
function discard(g, id) {
  if (!canDiscard(g, id)) throw new Error('That card can’t be thrown away');
  const n = gone(copy(g), [id]);
  n.pile.push(id);
  if (n.stage === 'over') return n;
  if (!n.deck.length) return finish(n, null); // the deck ran out: nobody went out, and both sides count what they hold
  n.took = n.drew = null;
  n.turn = 1 - n.turn;
  n.stage = 'draw';
  return n;
}
// 0 or 1 for the winner of a finished game, 2 for a tie, null while it's still going. The fewest points win.
function champion(g) {
  if (g.stage !== 'over' || !isLast(g)) return null;
  const [a, b] = totals(g);
  return a === b ? 2 : a < b ? 0 : 1;
}

/* The computer player. It is only ever given what seen() returns, so it can't look at your cards or at the deck. */

function seen(g, who) {
  return { hand: g.hands[who].slice(), pile: g.pile.slice(), table: copy(g.table), goal: goalNow(g), took: g.took, down: g.down[who], theyAreDown: g.down[1 - who], theyHold: g.hands[1 - who].length, shown: g.shown[1 - who].slice() };
}
// slip: how often it plays carelessly. miss: how often it overlooks a useful face-up card. odds: whether it counts the cards that could still help.
const STYLE = { easy: { slip: 0.5, miss: 0.6, odds: false }, medium: { slip: 0.12, miss: 0.1, odds: false }, hard: { slip: 0, miss: 0, odds: true } };
function unseenIn(view) {
  const c = new Array(53).fill(2); c[52] = 4;
  for (const id of view.hand.concat(view.pile, view.shown, ...view.table.map((g) => g.cards))) c[typeOf(id)]--;
  return c;
}
// How good a hand is before laying down, lower being better: cards to go, then (for a careful player) the chance of getting closer, then points.
function worth(ids, view, style, unseen) {
  const c = counted(ids), n = away(c, view.goal);
  let cost = n * 100 + total(ids) * (view.theyAreDown ? 0.9 : view.theyHold < 8 ? 0.4 : 0.15);
  if (style.odds && n > 0) {
    let good = 0, all = 0;
    for (let t = 0; t < 53; t++) { all += unseen[t]; if (unseen[t] > 0) { c[t]++; if (away(c, view.goal) < n) good += unseen[t]; c[t]--; } }
    cost -= 130 * good / Math.max(1, all);
  }
  return cost;
}
// chance() gives a number from 0 up to 1.
function chooseTake(view, level, chance) {
  const top = view.pile[view.pile.length - 1], style = STYLE[level];
  if (isJoker(top)) return 'pile';
  if (style.miss && chance() < style.miss) return 'deck';
  if (view.down) return view.table.some((g) => ends(g, top).length) ? 'pile' : 'deck';
  const now = away(counted(view.hand), view.goal), then = away(counted(view.hand.concat(top)), view.goal);
  return then < now ? 'pile' : 'deck';
}
function chooseDiscard(view, level, chance) {
  const style = STYLE[level], options = view.hand.filter((id) => id !== view.took && (!isJoker(id) || view.hand.length === 1));
  if (!options.length) return view.hand.find((id) => id !== view.took) ?? view.hand[0];
  const high = options.slice().sort((a, b) => pointsOf(b) - pointsOf(a) || a - b);
  if (view.down) return style.slip && chance() < style.slip ? high[Math.floor(chance() * high.length)] : high[0];
  if (style.slip && chance() < style.slip) {
    const spare = bestPlan(view.hand, view.goal).left.filter((id) => options.includes(id));
    if (spare.length) return spare[Math.floor(chance() * spare.length)];
  }
  const unseen = style.odds ? unseenIn(view) : null, tried = new Map();
  let best = null;
  for (const id of high) {
    if (tried.has(typeOf(id))) continue;
    tried.set(typeOf(id), 1);
    const cost = worth(without(view.hand, id), view, style, unseen);
    if (!best || cost < best.cost) best = { id, cost };
  }
  return best.id;
}

// Is this a game that can be carried on with? Used on whatever comes out of the browser's storage.
function isWhole(g) {
  try {
    const cards = g.deck.concat(g.pile, g.hands[0], g.hands[1], ...g.table.map((x) => x.cards)), goals = LENGTHS[g.length], pair = (x) => Array.isArray(x) && x.length === 2;
    const played = g.round + (g.stage === 'over' ? 1 : 0);
    return cards.length === CARDS && new Set(cards).size === CARDS && cards.every((id) => Number.isInteger(id) && id >= 0 && id < CARDS)
      && LEVELS.includes(g.level) && !!goals && Number.isInteger(g.round) && g.round >= 0 && g.round < goals.length
      && pair(g.scores) && g.scores.every((s) => s.length === played && s.every((n) => Number.isInteger(n) && n >= 0))
      && ['draw', 'play', 'over'].includes(g.stage) && [0, 1].includes(g.turn) && [0, 1].includes(g.dealer) && pair(g.shown) && pair(g.down)
      && g.table.every(sound) && (g.pile.length > 0 || g.stage === 'play') && (g.stage !== 'draw' || g.deck.length > 0)
      && (g.stage === 'over' ? pair(g.result.points) && [0, 1, null].includes(g.result.out) : g.hands.every((h) => h.length > 0));
  } catch (e) { return false; }
}
// Is this a proper set or run?
function sound(g) {
  const real = g.cards.filter((id) => !isJoker(id));
  if (g.cards.length < 3 || real.length < 2 || ![0, 1].includes(g.owner)) return false;
  if (g.kind === 'set') return real.every((id) => rankOf(id) === g.rank);
  return g.kind === 'run' && g.low >= 0 && topOf(g) <= 13 && g.cards.length <= 13 && g.cards.every((id, i) => isJoker(id) || (suitOf(id) === g.suit && rankOf(id) === (g.low + i) % 13));
}

return { CARDS, LEVELS, GOALS, DEAL, LENGTHS, STYLE, goalOf, isJoker, typeOf, suitOf, rankOf, pointsOf, total, nameOf, byRank, bySuit, without, ends, grown, allAdds, away, counted, plans, bestPlan, bestLay, openings, sound,
  newGame, nextRound, dealRound, goalNow, isLast, totals, canTake, take, layFor, layDown, canAdd, spots, addable, add, canDiscard, discard, champion, seen, unseenIn, chooseTake, chooseDiscard, isWhole };
})();
if (typeof module !== 'undefined') module.exports = Rules;
