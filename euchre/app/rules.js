// The rules of Euchre and the computer players. Nothing about the page is in here.
// Seats go round the table: 0 is you, 1 is on your left, 2 is your partner, 3 is on your right. Seats 0 and 2 are a team.
// A card is a number from 0 to 23: six to a suit, 9 10 J Q K A. The suits are in an order that puts the two of one color two apart.
const Rules = (() => {
const DECK = 24, SUITS = ['spades', 'hearts', 'clubs', 'diamonds'], NINE = 0, TEN = 1, JACK = 2, ACE = 5;
const LEVELS = ['easy', 'medium', 'hard'], GOALS = [5, 10];
const RANKS = ['9', '10', 'jack', 'queen', 'king', 'ace'];
const suitOf = (id) => Math.floor(id / 6), rankOf = (id) => id % 6, other = (suit) => (suit + 2) % 4;
const nameOf = (id) => RANKS[rankOf(id)] + ' of ' + SUITS[suitOf(id)];
const next = (seat) => (seat + 1) % 4, mate = (seat) => (seat + 2) % 4, team = (seat) => seat % 2;
const isRight = (id, trump) => trump !== null && rankOf(id) === JACK && suitOf(id) === trump;
const isLeft = (id, trump) => trump !== null && rankOf(id) === JACK && suitOf(id) === other(trump);
// The suit a card counts as. The jack of trump's color is a trump, whatever is printed on it.
const suitNow = (id, trump) => (isLeft(id, trump) ? trump : suitOf(id));
// How strong a card is in a trick where this suit was led. 0 can't win.
function power(id, trump, led) {
  if (isRight(id, trump)) return 30;
  if (isLeft(id, trump)) return 29;
  if (suitOf(id) === trump) return 20 + rankOf(id);
  return suitOf(id) === led ? 10 + rankOf(id) : 0;
}
function legal(hand, led, trump) {
  if (led === null) return hand.slice();
  const same = hand.filter((id) => suitNow(id, trump) === led);
  return same.length ? same : hand.slice();
}
// Who is winning the cards on the table: the place in the list, or -1.
function best(cards, trump) {
  if (!cards.length) return -1;
  const led = suitNow(cards[0].id, trump);
  let b = 0;
  for (let i = 1; i < cards.length; i++) if (power(cards[i].id, trump, led) > power(cards[b].id, trump, led)) b = i;
  return b;
}
const sum = (a) => a.reduce((x, y) => x + y, 0);

/* The game. It is a start (the shuffled cards and what was agreed) and a list of what everyone did, and everything else follows from those.
   So taking something back, or checking a saved game, is only a matter of playing the list again. */

function shuffled(below) {
  const cards = Array.from({ length: DECK }, (_, i) => i);
  for (let i = DECK - 1; i > 0; i--) { const j = below(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}
const NONE = { stick: false, alone: false, farmer: false };
function newGame(level, goal, rules, below) {
  return build({ v: 1, level, goal, rules: { ...NONE, ...rules }, cards: shuffled(below), dealer: below(4), score: [0, 0], hand: 1 }, []);
}
function build(start, log) {
  const c = start.cards, first = next(start.dealer), hands = [[], [], [], []];
  for (let i = 0; i < 4; i++) hands[(first + i) % 4] = c.slice(i * 5, i * 5 + 5);
  const g = {
    start, log: [], level: start.level, goal: start.goal, rules: start.rules, dealer: start.dealer, hand: start.hand, before: start.score, score: start.score.slice(),
    hands, up: c[20], hidden: c.slice(21), phase: 'first', turn: first, calls: [null, null, null, null], traded: null, asked: 0,
    trump: null, maker: null, alone: false, down: null, tricks: [], table: [], won: [0, 0], gain: null, over: false,
  };
  if (g.rules.farmer) askTrade(g);
  log.forEach((a) => step(g, a));
  return g;
}
const sitting = (g) => (g.alone ? mate(g.maker) : null);
const after = (g, seat) => (next(seat) === sitting(g) ? next(next(seat)) : next(seat));
// Farmer's hand: three 9s or three 10s can be traded for the three hidden cards, before anyone calls. Only one player can, and the first in turn gets the chance.
function lows(hand) {
  for (const r of [NINE, TEN]) { const same = hand.filter((id) => rankOf(id) === r); if (same.length >= 3) return same; }
  return null;
}
function askTrade(g) {
  while (g.asked < 4) {
    const seat = (g.dealer + 1 + g.asked) % 4;
    if (lows(g.hands[seat])) { g.phase = 'trade'; g.turn = seat; return; }
    g.asked++;
  }
  g.phase = 'first';
  g.turn = next(g.dealer);
}
const fail = (why) => { throw new Error(why); };
// Everything anyone can do. The list of these is the game's record.
function step(g, a) {
  const seat = g.turn;
  if (g.phase === 'trade') {
    if (a.do !== 'trade') fail('trade');
    if (!a.yes) { g.asked++; askTrade(g); }
    else {
      // With four of a kind, the one that matches the turned-up card stays.
      const same = lows(g.hands[seat]), out = same.sort((x, y) => (suitOf(x) === suitOf(g.up)) - (suitOf(y) === suitOf(g.up)) || x - y).slice(0, 3), got = g.hidden;
      g.hands[seat] = g.hands[seat].filter((id) => !out.includes(id)).concat(got);
      g.hidden = out;
      g.traded = { seat, rank: rankOf(out[0]), out, got };
      g.asked = 4;
      askTrade(g);
    }
  } else if (g.phase === 'first' || g.phase === 'second') {
    if (a.do === 'pass') {
      if (mustCall(g)) fail('must call');
      g.calls[seat] = { pass: g.phase };
      if (seat !== g.dealer) g.turn = next(seat);
      else if (g.phase === 'first') { g.phase = 'second'; g.turn = next(seat); g.calls = [null, null, null, null]; }
      else { g.phase = 'thrown'; g.turn = null; }
    } else {
      if (a.do !== 'call' || !suits(g).includes(a.suit)) fail('call');
      g.trump = a.suit;
      g.maker = seat;
      g.alone = !!a.alone || mustBeAlone(g, seat);
      g.calls[seat] = { suit: a.suit, alone: g.alone };
      if (g.phase === 'first') {
        g.hands[g.dealer] = g.hands[g.dealer].concat(g.up);
        g.took = true;
        g.turn = g.dealer;
        // A dealer who is sitting this one out takes the card and never plays it.
        if (g.dealer === sitting(g)) lead(g); else g.phase = 'discard';
      } else lead(g);
    }
  } else if (g.phase === 'discard') {
    if (a.do !== 'discard' || !g.hands[seat].includes(a.id)) fail('discard');
    g.hands[seat] = g.hands[seat].filter((id) => id !== a.id);
    g.down = a.id;
    lead(g);
  } else if (g.phase === 'play') {
    if (a.do !== 'play' || !choices(g).includes(a.id)) fail('play');
    g.hands[seat] = g.hands[seat].filter((id) => id !== a.id);
    g.table = g.table.concat({ seat, id: a.id });
    if (g.table.length < (g.alone ? 3 : 4)) g.turn = after(g, seat);
    else {
      const w = g.table[best(g.table, g.trump)].seat;
      g.won[team(w)]++;
      g.tricks.push({ cards: g.table, winner: w });
      g.phase = 'trick';
      g.turn = w;
    }
  } else if (g.phase === 'trick') {
    if (a.do !== 'sweep') fail('sweep');
    g.table = [];
    if (g.tricks.length < 5) g.phase = 'play';
    else {
      g.gain = points(g.won[team(g.maker)], g.alone, team(g.maker));
      g.score = g.score.map((s, i) => s + g.gain[i]);
      g.phase = 'scored';
      g.turn = null;
      g.over = g.score.some((s) => s >= g.goal);
    }
  } else fail('nothing to do');
  g.log.push(a);
}
function lead(g) { g.phase = 'play'; g.turn = after(g, g.dealer); }
function points(tricks, alone, side) {
  const p = [0, 0];
  if (tricks < 3) p[1 - side] = 2; else p[side] = tricks < 5 ? 1 : alone ? 4 : 2;
  return p;
}
const act = (g, a) => build(g.start, g.log.concat(a));
const back = (g) => build(g.start, g.log.slice(0, -1));
const nextHand = (g, below) => build({ ...g.start, cards: shuffled(below), dealer: next(g.dealer), score: g.score, hand: g.hand + 1 }, []);
// What the player whose turn it is may do
const suits = (g) => (g.phase === 'first' ? [suitOf(g.up)] : g.phase === 'second' ? [0, 1, 2, 3].filter((s) => s !== suitOf(g.up)) : []);
const mustCall = (g) => g.rules.stick && g.phase === 'second' && g.turn === g.dealer;
const mustBeAlone = (g, seat) => g.rules.alone && g.phase === 'first' && seat === mate(g.dealer);
const choices = (g) => (g.phase === 'play' ? legal(g.hands[g.turn], g.table.length ? suitNow(g.table[0].id, g.trump) : null, g.trump) : []);

// What is kept between visits, and a careful way back from it: anything that isn't a real game gives null.
const pack = (g) => JSON.stringify({ start: g.start, log: g.log });
function unpack(text) {
  try {
    const { start: s, log } = JSON.parse(text);
    const good = s.v === 1 && LEVELS.includes(s.level) && GOALS.includes(s.goal) && Object.keys(NONE).every((k) => typeof s.rules[k] === 'boolean')
      && Array.isArray(s.cards) && s.cards.length === DECK && [...s.cards].sort((a, b) => a - b).every((id, i) => id === i)
      && [0, 1, 2, 3].includes(s.dealer) && s.score.length === 2 && s.score.every((n) => Number.isInteger(n) && n >= 0 && n < s.goal) && Number.isInteger(s.hand) && Array.isArray(log);
    return good ? build(s, log) : null;
  } catch (e) { return null; }
}

/* What one player at the table can know. The computer players and the hints are given this and nothing else. */

function seen(g, seat) {
  const mine = g.hands[seat], gone = g.tricks.flatMap((t) => t.cards).concat(g.table).map((p) => p.id);
  const v = {
    seat, hand: mine.slice(), left: g.hands.map((h) => h.length), dealer: g.dealer, up: g.up, took: !!g.took, phase: g.phase, turn: g.turn, calls: g.calls.slice(),
    trump: g.trump, maker: g.maker, alone: g.alone, sits: sitting(g), table: g.table.slice(), gone, played: g.tricks.flatMap((t) => t.cards).concat(g.table), won: g.won.slice(), score: g.score.slice(), goal: g.goal, rules: g.rules,
    traded: g.traded && { seat: g.traded.seat, rank: g.traded.rank }, suits: suits(g), must: mustCall(g), mustAlone: g.turn !== null && mustBeAlone(g, g.turn),
    // Cards only this player has seen
    away: (g.down !== null && g.dealer === seat ? [g.down] : []).concat(g.traded && g.traded.seat === seat ? g.traded.out : []),
  };
  // Who has shown that they have none of a suit
  v.out = [[], [], [], []];
  for (const t of g.tricks.map((x) => x.cards).concat([g.table])) t.forEach((p) => { const led = suitNow(t[0].id, g.trump); if (suitNow(p.id, g.trump) !== led && !v.out[p.seat].includes(led)) v.out[p.seat].push(led); });
  return v;
}

/* Thinking ahead: deal the cards nobody has seen at random, in ways that fit what is known, and see how each choice turns out. */

const dealerHasUp = (v) => v.took && v.dealer !== v.seat && !v.gone.includes(v.up);
function imagine(v, rnd) {
  const known = new Set([...v.hand, ...v.gone, ...v.away, v.up]), base = [];
  for (let id = 0; id < DECK; id++) if (!known.has(id)) base.push(id);
  let hands;
  for (let tries = 0; tries < 40; tries++) {
    hands = [[], [], [], []];
    const room = v.left.slice(), strict = tries < 25;
    room[v.seat] = 0;
    if (dealerHasUp(v)) { hands[v.dealer].push(v.up); room[v.dealer]--; }
    const can = (id, s) => room[s] > 0 && !(strict && v.out[s].includes(suitNow(id, v.trump)));
    const where = (id) => [0, 1, 2, 3].filter((s) => can(id, s)).length;
    let rest = base.map((id) => ({ id, k: rnd() }));
    // The cards with the fewest places to go are dealt first. What's left over is hidden.
    const tight = strict && v.out.some((o) => o.length);
    if (tight) rest.forEach((c) => { c.k += where(c.id); });
    rest.sort((x, y) => x.k - y.k);
    let hidden = rest.length - sum(room), ok = true;
    for (const { id } of rest) {
      const spots = [0, 1, 2, 3].filter((s) => can(id, s)), n = spots.reduce((t, s) => t + room[s], 0) + hidden;
      if (n <= 0) { ok = false; break; }
      let r = rnd() * n, to = -1;
      for (const s of spots) { r -= room[s]; if (r < 0) { to = s; break; } }
      if (to < 0) { if (hidden > 0) { hidden--; continue; } to = spots[spots.length - 1]; if (to === undefined) { ok = false; break; } }
      hands[to].push(id);
      room[to]--;
    }
    if (!ok || sum(room)) continue;
    // Whoever called trump very likely has some.
    if (v.maker !== null && v.maker !== v.seat && tries < 12) {
      const had = hands[v.maker].concat(v.played.filter((p) => p.seat === v.maker).map((p) => p.id)).filter((id) => suitNow(id, v.trump) === v.trump).length;
      if (had < 2 && rnd() < 0.85) continue;
    }
    break;
  }
  hands[v.seat] = v.hand.slice();
  return hands;
}

// Plays every way the cards could fall, for the most tricks each side can be sure of. It runs thousands of times a turn, so hands are kept as bits here.
const TABLES = [0, 1, 2, 3].map((trump) => {
  const now = Array.from({ length: DECK }, (_, id) => suitNow(id, trump)), high = now.map((s, id) => power(id, trump, s));
  const order = now.map((_, id) => id).sort((x, y) => now[x] - now[y] || high[y] - high[x]);
  return { trump, now, high, order, suit: [0, 1, 2, 3].map((s) => now.reduce((m, x, id) => (x === s ? m | (1 << id) : m), 0)) };
});
// The tricks seat 0 and 2's side takes from here on, counting the one on the table.
function solve(hands, table, turn, trump, sits) {
  const T = TABLES[trump], H = hands.map((h) => h.reduce((m, id) => m | (1 << id), 0)), size = sits === null ? 4 : 3;
  function go(seat, count, led, top, who, on, lo, hi) {
    if (count === size) {
      const mine = who % 2 === 0 ? 1 : 0;
      return H[who] ? mine + go(who, 0, -1, -1, -1, 0, lo - mine, hi - mine) : mine;
    }
    const hand = H[seat], same = led < 0 ? 0 : hand & T.suit[led], list = same || hand, us = seat % 2 === 0, others = (H[0] | H[1] | H[2] | H[3] | on) & ~hand;
    let n = (seat + 1) % 4, value = us ? -1 : 9, was = -1, gap = false;
    if (n === sits) n = (n + 1) % 4;
    for (let i = 0; i < DECK; i++) {
      const id = T.order[i], bit = 1 << id;
      if (was >= 0 && others & bit) gap = true;
      if (!(list & bit)) continue;
      // Two cards with nothing between them are as good as each other, so one is enough.
      if (was >= 0 && !gap && T.now[was] === T.now[id]) { was = id; continue; }
      was = id;
      gap = false;
      const s = T.now[id], beats = led < 0 || (s === led || s === trump) && T.high[id] + (s === trump ? 50 : 0) > top;
      H[seat] = hand & ~bit;
      const got = beats ? go(n, count + 1, led < 0 ? s : led, T.high[id] + (s === trump ? 50 : 0), seat, on | bit, lo, hi) : go(n, count + 1, led, top, who, on | bit, lo, hi);
      if (us) { if (got > value) value = got; if (value > lo) lo = value; } else { if (got < value) value = got; if (value < hi) hi = value; }
      if (lo >= hi) break;
    }
    H[seat] = hand;
    return value;
  }
  if (!table.length) return go(turn, 0, -1, -1, -1, 0, -1, 9);
  const b = table[best(table, trump)], s = T.now[b.id];
  return go(turn, table.length, T.now[table[0].id], T.high[b.id] + (s === trump ? 50 : 0), b.seat, table.reduce((m, p) => m | (1 << p.id), 0), -1, 9);
}

/* A steady player's habits. t holds { trump, maker, sits, table, gone (the cards known to be out of play), early (the first two tricks) }, and the hand is the player's own. */

const lowest = (ids, trump) => ids.reduce((x, y) => (keep(y, trump) < keep(x, trump) ? y : x));
const keep = (id, trump) => (suitNow(id, trump) === trump ? power(id, trump, trump) : rankOf(id));
// Is this the highest card of its suit that hasn't been played?
function boss(id, trump, gone, hand) {
  const s = suitNow(id, trump), p = power(id, trump, s);
  for (let c = 0; c < DECK; c++) if (suitNow(c, trump) === s && power(c, trump, s) > p && !gone.includes(c) && !hand.includes(c)) return false;
  return true;
}
// The least useful card to throw away: a lone low card first, so its suit can be trumped later.
function waste(ids, hand, trump) {
  const plain = ids.filter((id) => suitNow(id, trump) !== trump);
  if (!plain.length) return lowest(ids, trump);
  const trumps = hand.some((id) => suitNow(id, trump) === trump);
  const worth = (id) => rankOf(id) * 2 + (rankOf(id) === ACE ? 6 : 0) - (trumps && rankOf(id) !== ACE && hand.filter((x) => suitNow(x, trump) === suitOf(id)).length === 1 ? 3 : 0);
  return plain.reduce((x, y) => (worth(y) < worth(x) ? y : x));
}
function steady(hand, seat, t) {
  const { trump, table, gone } = t, trumps = hand.filter((id) => suitNow(id, trump) === trump), plain = hand.filter((id) => suitNow(id, trump) !== trump);
  if (hand.length === 1) return hand[0];
  if (!table.length) {
    const makers = team(seat) === team(t.maker), aces = plain.filter((id) => boss(id, trump, gone, hand));
    const top = trumps.length ? trumps.reduce((x, y) => (keep(y, trump) > keep(x, trump) ? y : x)) : null;
    let out = 0;
    for (let c = 0; c < DECK; c++) if (suitNow(c, trump) === trump && !gone.includes(c) && !hand.includes(c)) out++;
    if (makers && top !== null && out) {
      if (seat === t.maker && (boss(top, trump, gone, hand) || trumps.length >= 3)) return top;
      if (seat !== t.maker && t.early) return top;
    }
    if (aces.length) {
      const len = (id) => hand.filter((x) => suitNow(x, trump) === suitOf(id)).length;
      return aces.reduce((x, y) => (len(y) < len(x) ? y : x));
    }
    if (makers && top !== null && out && trumps.length > 1) return top;
    if (plain.length) {
      const alone = plain.filter((id) => hand.filter((x) => suitNow(x, trump) === suitOf(id)).length === 1);
      if (trumps.length && alone.length) return lowest(alone, trump);
      return plain.reduce((x, y) => (rankOf(y) > rankOf(x) ? y : x));
    }
    return lowest(hand, trump);
  }
  const led = suitNow(table[0].id, trump), list = legal(hand, led, trump);
  if (list.length === 1) return list[0];
  const b = table[best(table, trump)], high = power(b.id, trump, led), beats = list.filter((id) => power(id, trump, led) > high);
  const last = table.length === (t.sits === null ? 4 : 3) - 1, ours = team(b.seat) === team(seat), follow = suitNow(list[0], trump) === led;
  const low = (ids) => (follow ? lowest(ids, trump) : waste(ids, hand, trump));
  const under = list.filter((id) => !beats.includes(id));
  if (ours) {
    const safe = last || boss(b.id, trump, gone, hand) || high >= 14 || !beats.length;
    if (!safe && follow) { const sure = beats.filter((id) => boss(id, trump, gone, hand)); if (sure.length) return lowest(sure, trump); }
    return low(under.length ? under : list);
  }
  if (!beats.length) return low(list);
  if (last) return lowest(beats, trump);
  if (follow) {
    const sure = beats.filter((id) => boss(id, trump, gone, hand));
    if (sure.length) return lowest(sure, trump);
    return led === trump || table.length > 1 ? beats.reduce((x, y) => (power(y, trump, led) > power(x, trump, led) ? y : x)) : low(under.length ? under : list);
  }
  return lowest(beats, trump);
}
// Which card the dealer puts away
const putAway = (hand, trump) => waste(hand, hand, trump);

/* How good a hand is with this suit as trump: about how many tricks it should take by itself. */

function strength(hand, trump) {
  const trumps = hand.filter((id) => suitNow(id, trump) === trump);
  let n = sum(trumps.map((id) => (isRight(id, trump) ? 1.05 : isLeft(id, trump) ? 0.9 : rankOf(id) === ACE ? 0.75 : rankOf(id) > JACK ? 0.6 : 0.5)));
  if (trumps.length > 2) n += 0.25 * (trumps.length - 2);
  for (const s of [0, 1, 2, 3]) {
    if (s === trump) continue;
    const own = hand.filter((id) => suitNow(id, trump) === s);
    if (own.some((id) => rankOf(id) === ACE)) n += own.length > 2 ? 0.4 : 0.6;
    else if (own.length > 1 && own.some((id) => rankOf(id) === ACE - 1)) n += 0.2;
    if (!own.length && trumps.length > 1) n += 0.2;
  }
  return n;
}
// A player's hand once a call is made, and what the turned-up card does for it
function ifCalled(v, suit) {
  let hand = v.hand, gift = 0;
  if (v.phase === 'first') {
    const worth = isRight(v.up, suit) ? 0.9 : rankOf(v.up) === ACE ? 0.6 : 0.45;
    if (v.seat === v.dealer) { hand = hand.concat(v.up); const away = putAway(hand, suit); hand = hand.filter((id) => id !== away); }
    else gift = v.dealer === mate(v.seat) ? worth : -worth;
  }
  return { hand, gift };
}
const byHand = (v, suit) => { const { hand, gift } = ifCalled(v, suit); return strength(hand, suit) + gift; };

// The average points of a call, over hands dealt at random and played out by steady players. A minus is points for the others.
function tryCall(v, suit, alone, tries, rnd) {
  const { hand } = ifCalled(v, suit), me = v.seat, first = v.phase === 'first', sits = alone ? mate(me) : null;
  let total = 0;
  for (let k = 0; k < tries; k++) {
    const hands = imagine(v, rnd);
    hands[me] = hand.slice();
    if (first && v.dealer !== me && v.dealer !== sits) { const d = hands[v.dealer]; d.push(v.up); d.splice(d.indexOf(putAway(d, suit)), 1); }
    const t = { trump: suit, maker: me, sits, table: [], gone: first ? [] : [v.up], early: true };
    let turn = next(v.dealer) === sits ? next(next(v.dealer)) : next(v.dealer), tricks = 0;
    for (let n = 0; n < 5; n++) {
      t.table = [];
      t.early = n < 2;
      for (let i = 0; i < (alone ? 3 : 4); i++) {
        const id = steady(hands[turn], turn, t);
        hands[turn].splice(hands[turn].indexOf(id), 1);
        t.table.push({ seat: turn, id });
        turn = next(turn);
        if (turn === sits) turn = next(turn);
      }
      turn = t.table[best(t.table, suit)].seat;
      t.gone = t.gone.concat(t.table.map((p) => p.id));
      if (team(turn) === team(me)) tricks++;
    }
    const p = points(tricks, alone, team(me));
    total += p[team(me)] - p[1 - team(me)];
  }
  return total / tries;
}

/* The computer players. Each gets v from seen(), and gives back something for act(). */

// How each one plays. sharp: thinks ahead. slips: how often it does something careless. nerve: how strong a hand must be before it calls.
const STYLE = { easy: { sharp: false, slips: 0.4, nerve: 2.6, wobble: 0.9, solo: 4.6 }, medium: { sharp: false, slips: 0.12, nerve: 2.15, wobble: 0.2, solo: 3.9 }, hard: { sharp: true, slips: 0 } };
// What passing is worth to a sharp player, in points: by round, then by how many seats after the dealer.
const PASSED = { first: [0.1, 0.3, 0.6, 0.4], second: [0, 0, 0.1, 0] };
function choose(v, level, rnd) {
  const how = STYLE[level];
  if (v.phase === 'trade') return { do: 'trade', yes: true };
  if (v.phase === 'discard') return { do: 'discard', id: putAway(v.hand, v.trump) };
  if (v.phase === 'first' || v.phase === 'second') return call(v, how, rnd);
  return { do: 'play', id: card(v, how, rnd).id };
}
function call(v, how, rnd) {
  const need = v.goal - v.score[team(v.seat)];
  if (!how.sharp) {
    const all = v.suits.map((suit) => ({ suit, n: byHand(v, suit) + (rnd() - 0.5) * how.wobble })).sort((x, y) => y.n - x.n), top = all[0], alone = v.mustAlone || (need > 2 && top.n >= how.solo);
    return top.n >= how.nerve + (v.mustAlone ? 0.9 : 0) || v.must ? { do: 'call', suit: top.suit, alone } : { do: 'pass' };
  }
  let top = null;
  for (const suit of v.suits) {
    const guess = byHand(v, suit);
    if (guess < 1.3 && !v.must) continue;
    const option = { suit, alone: v.mustAlone, worth: tryCall(v, suit, v.mustAlone, 60, rnd) };
    if (!v.mustAlone && need > 2 && option.worth > 0.7 && guess > 2.8) { const solo = tryCall(v, suit, true, 60, rnd); if (solo > option.worth + 0.1) { option.alone = true; option.worth = solo; } }
    if (!top || option.worth > top.worth) top = option;
  }
  return top && (top.worth > PASSED[v.phase][(v.seat - v.dealer + 4) % 4] || v.must) ? { do: 'call', suit: top.suit, alone: top.alone, worth: top.worth } : { do: 'pass' };
}
function card(v, how, rnd) {
  const led = v.table.length ? suitNow(v.table[0].id, v.trump) : null, list = legal(v.hand, led, v.trump);
  const gone = v.gone.concat(v.away, v.took ? [] : [v.up]);
  const t = { trump: v.trump, maker: v.maker, sits: v.sits, table: v.table, gone, early: v.won[0] + v.won[1] < 2 };
  const habit = steady(v.hand, v.seat, t);
  if (list.length === 1) return { id: list[0], why: 'only' };
  if (!how.sharp) return { id: rnd() < how.slips ? list[Math.floor(rnd() * list.length)] : habit };
  // Never take a trick away from a partner who has already won it.
  const b = v.table.length ? v.table[best(v.table, v.trump)] : null, size = v.sits === null ? 4 : 3;
  const ours = b && team(b.seat) === team(v.seat), sure = ours && (v.table.length === size - 1 || (boss(b.id, v.trump, gone, v.hand) && suitNow(b.id, v.trump) === v.trump));
  const under = b ? list.filter((id) => power(id, v.trump, led) <= power(b.id, v.trump, led)) : [];
  const pool = sure && under.length ? under : list;
  if (pool.length === 1) return { id: pool[0] };
  const total = new Map(pool.map((id) => [id, 0])), tries = v.hand.length === 5 ? 24 : v.hand.length === 4 ? 40 : 60, us = team(v.seat);
  for (let k = 0; k < tries; k++) {
    const hands = imagine(v, rnd);
    for (const id of pool) {
      const h = hands.map((x) => x.slice()), table = v.table.concat({ seat: v.seat, id });
      h[v.seat].splice(h[v.seat].indexOf(id), 1);
      let n = next(v.seat);
      if (n === v.sits) n = next(n);
      const got = v.won[0] + solve(h, table, n, v.trump, v.sits), made = team(v.maker) === 0 ? got : 5 - got, p = points(made, v.alone, team(v.maker));
      total.set(id, total.get(id) + p[us] - p[1 - us] + (us ? 5 - got : got) * 0.03);
    }
  }
  // Habit decides unless thinking ahead finds something clearly better. Taking a trick from a partner has to be better still.
  const start = pool.includes(habit) ? habit : lowest(pool, v.trump);
  let id = start;
  for (const x of pool) if (total.get(x) > total.get(id)) id = x;
  const steals = ours && !under.includes(id) && under.length;
  if (steals) { const low = under.includes(start) ? start : lowest(under, v.trump); if (total.get(id) - total.get(low) < 0.45 * tries) id = low; }
  else if (total.get(id) - total.get(start) < 0.06 * tries) id = start;
  return { id };
}

return { DECK, SUITS, RANKS, LEVELS, GOALS, NONE, JACK, ACE, suitOf, rankOf, other, nameOf, next, mate, team, isRight, isLeft, suitNow, power, legal, best, newGame, act, back, nextHand, build, suits, mustCall, mustBeAlone, choices, sitting, lows, points, pack, unpack, seen, imagine, solve, steady, putAway, strength, byHand, tryCall, choose, boss, shuffled, PASSED, STYLE };
})();
if (typeof module !== 'undefined') module.exports = Rules;
