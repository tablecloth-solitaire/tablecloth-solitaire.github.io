// Draws the game and handles taps, drags and the buttons. The rules and the computer player are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-contract-rummy.game.v1', FOUR = 'tablecloth-contract-rummy.fourColors', SORT = 'tablecloth-contract-rummy.sort';
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const PLURALS = ['aces', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s', 'jacks', 'queens', 'kings'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const $ = (id) => document.getElementById(id);
// Opening a window puts the keyboard on one of its buttons, which can scroll a tall window down past its own title. Start at the top.
function show(id) { $(id).showModal(); $(id).scrollTop = 0; }
const board = $('board');
const last = (list) => list[list.length - 1];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const the = (id) => (R.isJoker(id) ? 'a joker' : 'the ' + R.nameOf(id));
const count = (n, what) => n + ' ' + what + (n === 1 ? '' : 's');
const partName = (g) => (g.kind === 'set' ? 'set' : 'run') + ' of ' + g.size;
// "a set of 3 and a run of 5", "two runs of 4"
function goalText(goal) {
  const names = goal.map(partName), said = [];
  for (const n of new Set(names)) { const k = names.filter((x) => x === n).length; said.push(k === 1 ? 'a ' + n : NUMBERS[k] + ' ' + n.replace(' ', 's ')); }
  return said.join(' and ');
}

let game, msg, picked = null, hinted = null, plan = null, news = [], timer = 0;

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store(SAVE, JSON.stringify(game));

// A fair whole number from 0 to n - 1, from the browser's own random source.
function below(n) {
  const top = Math.floor(4294967296 / n) * n, box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= top);
  return box[0] % n;
}
const chance = () => below(1e6) / 1e6;
const mine = () => game.turn === 0 && game.stage !== 'over';

/* Pictures of cards */

const pip = (s) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + (s === 'star' ? 'star' : SUITS[s]) + '"></use></svg>';
const colorOf = (id) => (R.isJoker(id) ? ' joker' : ' ' + SUITS[R.suitOf(id)] + (R.suitOf(id) % 2 ? ' red' : ''));
function face(id) {
  if (R.isJoker(id)) return '<span class="word">Joker</span><span class="pip">' + pip('star') + '</span>';
  return '<span class="top"><span>' + RANKS[R.rankOf(id)] + '</span>' + pip(R.suitOf(id)) + '</span><span class="pip">' + pip(R.suitOf(id)) + '</span>';
}
// A small card. A joker on the table shows the number it stands for, over its star.
function mini(id, as, more = '') {
  const text = R.isJoker(id) ? (as === undefined ? '' : RANKS[as]) : RANKS[R.rankOf(id)];
  return '<span class="mini' + colorOf(id) + more + '" data-card="' + id + '"><b>' + text + '</b>' + pip(R.isJoker(id) ? 'star' : R.suitOf(id)) + '</span>';
}
// An empty place on the ticket, with a faint picture of a card that would fill it.
const blank = (rank, suit) => '<span class="mini blank">' + (rank === undefined ? '' : '<b>' + RANKS[rank] + '</b>' + (suit === undefined ? '' : pip(suit))) + '</span>';

/* Sizes: tries every arrangement and keeps the one with the biggest cards in your hand. */

let size = null;
const ROWMAX = 6, MOST = 11, GAP = 5, LIFT = 12, SPACE = 8;
// On a short screen the words under the piles and over the sets and runs are left out, and the ticket's top line says the goal instead.
const ticketTall = (m, tight) => Math.ceil(26 + (tight ? 5 : 22) + 1.36 * m + 14);
const wideOf = (groups, m, step) => groups.reduce((n, k) => n + (k - 1) * step + m, 0);
function measure() {
  const W = board.clientWidth, H = board.clientHeight;
  let best = null;
  for (const tight of [false, true]) for (const rows of [2, 1]) for (const beside of [false, true]) {
    if ((beside && W < H * 1.5) || (tight && best && best.w >= 56)) continue;
    const each = rows === 2 ? ROWMAX : MOST, ticketW = beside ? Math.floor(W * 0.48) : Math.min(W, 640);
    // The ticket's cards: as big as this round's goal leaves room for, up to 46.
    const goal = game ? R.goalNow(game) : [], places = goal.reduce((n, g) => n + g.size, 0) || 10;
    const widest = Math.max(22, Math.min(46, Math.floor((ticketW - 24 - 14 * Math.max(1, goal.length - 1)) / places) - 2)), m = Math.min(28, Math.floor((ticketW - 52) / 10) - 2);
    for (let w = Math.min(118, Math.floor((W - 4 + GAP) / each) - GAP); w >= 34; w--) {
      const h = Math.round(w * 1.4), hand = LIFT + rows * h + (rows - 1) * GAP + 4;
      let p = null;
      for (let q = Math.round(w * 1.02); q >= (w > 56 ? w * 0.78 : Math.min(48, w * 0.86)); q--) {
        const piles = Math.round(q * 1.4) + (tight ? 6 : 24);
        const fits = (t) => (beside ? Math.max(piles, ticketTall(t, tight)) : piles + SPACE + ticketTall(t, tight)) + SPACE + hand <= H;
        if (!fits(m)) continue;
        let big = m;
        while (big < widest && fits(big + 1)) big++;
        p = { q, m: Math.min(big, widest), piles };
        break;
      }
      if (p) { if (!best || w > best.w + (tight && !best.tight ? 3 : 0)) best = { tight, rows, beside, w, h, p: p.q, m: p.m, piles: p.piles, W, H, ticketW }; break; }
    }
  }
  size = best || { tight: true, rows: 2, beside: false, w: 40, h: 56, p: 38, m: 24, piles: 77, W, H, ticketW: W };
  size.themW = (size.beside ? size.W - size.ticketW - SPACE : size.W) - 2 * size.p - 3 * SPACE - 6;
  board.className = 'board' + (size.beside ? ' beside' : '') + (size.tight ? ' tight' : '') + (four.checked ? ' four' : '');
  for (const k of ['w', 'p', 'm']) board.style.setProperty('--' + k, size[k] + 'px');
}
// How to line up sets and runs in a space: the size of the small cards, and how far each sits from the one before.
function pack(counts, wide, tall, most, one) {
  let best = null;
  for (const lines of counts.length > 1 && !one ? [1, 2] : [1]) {
    const m = Math.floor(Math.min(most, (tall - 6 * (lines - 1)) / lines / 1.36));
    const cut = lines === 1 ? [counts] : [counts.slice(0, Math.ceil(counts.length / 2)), counts.slice(Math.ceil(counts.length / 2))];
    const step = Math.min(...cut.map((line) => { const n = line.reduce((a, b) => a + b, 0); return n === line.length ? m : (wide - line.length * m - (line.length - 1) * 12 - 2) / (n - line.length); }), m + 2);
    const good = Math.min(step, m * 0.8);
    if (!best || good > best.good + 1) best = { m, step: Math.floor(step * 10) / 10, good, first: cut[0].length };
  }
  return best;
}

// The same for real sets and runs. When it gets too crowded to read, long runs show only their first and last cards.
function lineUp(groups, wide, tall, most, one) {
  const full = pack(groups.map((g) => g.cards.length), wide, tall, most, one);
  if (full.step >= full.m * 0.6 || !groups.some((g) => g.kind === 'run' && g.cards.length > 4)) return full;
  return { ...pack(groups.map((g) => (g.kind === 'run' && g.cards.length > 4 ? 3 : g.cards.length)), wide, tall, most, one), brief: true };
}

/* Drawing. Everything on the table is drawn again after each step, and cards that moved slide from where they were. */

const SORTS = ['goal', 'number', 'suit'];
let sorting = SORTS.includes(load(SORT)) ? load(SORT) : 'goal';
const useful = () => (game.down[0] ? (mine() && game.stage === 'play' ? R.addable(game).map((s) => s.id) : game.hands[0].filter((id) => game.table.some((g) => R.ends(g, id).length)))
  : plan ? [].concat(...plan.groups.map((g) => g.slots.filter((x) => x !== null)), plan.left.filter(R.isJoker)) : []);
const blanks = (p) => p.groups.reduce((n, g) => n + g.slots.filter((x) => x === null).length, 0);
function rethink() {
  const was = plan ? [].concat(...plan.groups.map((g) => g.slots)).filter((x) => x !== null) : [];
  const unseen = R.unseenIn(R.seen(game, 0));
  plan = game.down[0] || !game.hands[0].length ? null : R.bestPlan(game.hands[0], R.goalNow(game), (t) => unseen[t], was);
}
// Your cards in order, cut into rows without splitting cards that go together where that can be helped.
function handRows() {
  const hand = game.hands[0].slice(), marked = useful();
  let parts;
  if (sorting === 'goal') {
    const groups = plan ? plan.groups.map((g) => g.slots.filter((x) => x !== null)).filter((g) => g.length) : [marked.slice().sort(R.byRank)].filter((g) => g.length);
    const used = [].concat(...groups);
    parts = groups.concat([hand.filter((id) => !used.includes(id)).sort(R.byRank)]).filter((g) => g.length);
  } else parts = hand.sort(sorting === 'suit' ? R.bySuit : R.byRank).map((id) => [id]);
  if (size.rows === 1) return [[].concat(...parts)];
  const all = [].concat(...parts), half = Math.ceil(all.length / 2), cuts = [];
  if (all.length <= ROWMAX) return [all];
  parts.reduce((n, g) => { cuts.push(n + g.length); return n + g.length; }, 0);
  const loose = sorting === 'goal' && parts.length ? all.length - last(parts).length : all.length; // the loose cards can be cut anywhere
  for (let i = loose; i < all.length; i++) cuts.push(i);
  const ok = cuts.filter((n) => n <= ROWMAX && all.length - n <= ROWMAX && n > 0 && n < all.length).sort((a, b) => Math.abs(a - half) - Math.abs(b - half));
  const at = ok.length ? ok[0] : half;
  return [all.slice(0, at), all.slice(at)];
}
function standsFor(g, i) { return g.kind === 'set' ? g.rank : (g.low + i) % 13; }
function groupName(g) { return g.kind === 'set' ? cap(PLURALS[g.rank]) : cap(SUITS[g.suit]); }
function groupHtml(g, on, { m, step, brief }, live) {
  const whose = g.owner === 0 ? 'Your' : 'The computer’s';
  const label = whose + (g.kind === 'set' ? ' set of ' + PLURALS[g.rank] + ', ' + count(g.cards.length, 'card') : ' run of ' + SUITS[g.suit] + ', ' + rankWord(g.low) + ' to ' + rankWord(g.low + g.cards.length - 1));
  const all = g.cards.map((id, i) => mini(id, standsFor(g, i), news.includes(id) ? ' new' : ''));
  const cards = brief && g.kind === 'run' && all.length > 4 ? all[0] + '<span class="mini to">to</span>' + last(all) : all.join('');
  return '<button type="button" class="group' + (live ? ' live' : '') + '" data-on="' + on + '" style="--m:' + m + 'px;--s:' + (step - m).toFixed(1) + 'px;width:' + ((brief && g.kind === 'run' && all.length > 4 ? 2 : all.length - 1) * step + m).toFixed(1) + 'px" aria-label="' + label + (live ? '. Add ' + the(picked) + ' here.' : '') + '">' + cards + '</button>';
}
const rankWord = (place) => ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'][place % 13];

function draw(from = {}) {
  const g = game, S = size, up = g.stage === 'over', places = positions(), focus = keyOf(document.activeElement);
  const spots = picked !== null && mine() ? R.spots(g, picked).map((x) => x.on) : [];
  const live = (on) => spots.includes(on);
  // The deck and the face-up pile
  const takeOn = mine() && R.canTake(g), top = last(g.pile);
  const pile = top === undefined ? '<button type="button" class="card none" id="pile" disabled aria-label="No face-up card"></button>'
    : '<button type="button" class="card' + colorOf(top) + (takeOn && hinted !== 'deck' ? ' ready' : '') + (hinted === 'pile' ? ' hint' : '') + '" id="pile" data-id="' + top + '" aria-label="Face-up card, ' + R.nameOf(top) + '.' + (takeOn ? ' Take it.' : '') + '">' + face(top) + '</button>';
  $('piles').innerHTML = '<div><button type="button" class="card down' + (takeOn && hinted !== 'pile' ? ' ready' : '') + (hinted === 'deck' ? ' hint' : '') + '" id="deck" aria-label="Deck, ' + count(g.deck.length, 'card') + ' left.' + (takeOn ? ' Take one.' : '') + '"><span class="back"></span></button><span>Deck</span></div>'
    + '<div>' + pile + '<span>Face up</span></div>';
  // The computer's side
  const theirs = g.table.map((x, on) => ({ x, on })).filter((t) => t.x.owner === 1), n = g.hands[1].length;
  let side = '<p>Computer: <strong>' + (n ? count(n, 'card') : 'out!') + '</strong></p>';
  if (theirs.length) {
    const fit = lineUp(theirs.map((t) => t.x), S.themW, S.piles - (S.tight ? 24 : 26), 40);
    side += '<div class="line">' + theirs.map((t, i) => (i === fit.first ? '</div><div class="line">' : '') + groupHtml(t.x, t.on, fit, live(t.on))).join('') + '</div>';
  } else {
    const w = Math.floor(Math.min(34, (S.piles - (S.tight ? 28 : 34)) / 1.4)), step = Math.min(w * 0.7, (S.themW - w - 6) / Math.max(1, n - 1));
    side += '<div class="backs" style="--b:' + w + 'px;--s:' + (step - w).toFixed(1) + 'px">' + '<i></i>'.repeat(n) + '</div>';
  }
  $('them').innerHTML = side;
  // The ticket: what this round asks for, and once that's down, your sets and runs
  const goal = R.goalNow(g), of = R.LENGTHS[g.length].length;
  const inner = S.ticketW - 24, yours = g.table.map((x, on) => ({ x, on })).filter((t) => t.x.owner === 0);
  let head, body;
  if (g.down[0]) {
    head = up ? '' : 'Done! Get rid of the rest';
    const fit = lineUp(yours.map((t) => t.x), inner, 1.36 * S.m + 2, S.m, true);
    const wide = (g) => (fit.brief && g.kind === 'run' && g.cards.length > 4 ? 2 : g.cards.length - 1) * fit.step + fit.m;
    body = yours.map((t) => '<div style="min-width:' + wide(t.x).toFixed(1) + 'px"><p>' + groupName(t.x) + '</p>' + groupHtml(t.x, t.on, fit, live(t.on)) + '</div>').join('');
  } else {
    const togo = plan ? blanks(plan) : 0;
    head = !plan ? '' : togo ? count(togo, 'more card') + ' to go' : mine() && g.stage === 'play' ? 'Ready to lay down!' : 'All there!';
    const filled = plan ? plan.groups : goal.map((x) => ({ ...x, slots: new Array(x.size).fill(null) }));
    body = filled.map((x) => '<div style="min-width:' + (x.slots.length * (S.m + 2) - 2) + 'px" aria-label="' + cap(partName(x)) + ', ' + x.slots.filter((y) => y !== null).length + ' so far" role="img"><p>' + cap(partName(x)) + '</p><span class="slots" style="--m:' + S.m + 'px;--s:2px;width:' + (x.slots.length * (S.m + 2) - 2) + 'px">'
      + x.slots.map((id, i) => (id !== null ? mini(id, x.kind === 'set' ? x.rank : (x.low + i) % 13) : x.kind === 'set' ? blank(x.rank) : x.suit === undefined ? blank() : blank((x.low + i) % 13, x.suit))).join('') + '</span></div>').join('');
  }
  $('ticket').className = 'ticket' + (g.down[0] ? ' done' : plan && !plan.away ? ' ready' : '');
  $('ticket').innerHTML = '<h2><span>Round ' + (g.round + 1) + (S.tight && !g.down[0] ? ': ' + goalText(goal) : ' of ' + of) + '</span> <strong>' + (S.tight ? head.replace(/ more cards?/, '').replace('Ready to lay down!', 'Ready!') : head) + '</strong></h2><div class="parts">' + body + '</div>';
  // Your hand
  const marked = useful();
  $('hand').innerHTML = handRows().map((row) => {
    const step = Math.min(S.w + GAP, (S.W - 4 - S.w) / Math.max(1, row.length - 1));
    return '<div class="row" style="--s:' + (step - S.w).toFixed(1) + 'px">' + row.map((id) => '<button type="button" class="card' + colorOf(id) + (marked.includes(id) ? ' useful' : '') + (id === picked ? ' picked' : '') + (id === g.drew && g.turn === 0 ? ' fresh' : '') + '" data-id="' + id + '" aria-pressed="' + (id === picked) + '" aria-label="Your ' + R.nameOf(id) + (marked.includes(id) ? (g.down[0] ? ', fits on the table' : ', part of your goal') : '') + '">' + face(id) + '</button>').join('') + '</div>';
  }).join('');
  slide(places, from);
  if (focus) { const el = board.querySelector(focus); if (el) el.focus({ preventScroll: true }); }

  // The words and buttons
  $('level').textContent = LEVELS[g.level] + (g.length === 'short' ? ', short game' : '');
  const [a, b] = R.totals(g);
  $('me').textContent = a;
  $('it').textContent = b;
  const adding = g.down[0], fits = mine() && adding ? R.addable(g) : [], one = picked !== null && spots.length;
  const lay = $('lay');
  lay.textContent = !adding ? 'Lay down' : one ? 'Add it' : fits.length ? 'Add ' + fits.length : 'Add';
  lay.disabled = !(mine() && (adding ? fits.length : !!R.layFor(g)));
  lay.classList.toggle('glad', !lay.disabled);
  $('throw').disabled = !(mine() && picked !== null && R.canDiscard(g, picked));
  $('hint').disabled = !mine();
  $('sort').disabled = up;
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
  $('msg').className = msg.length > 78 ? 'long' : '';
}
const keyOf = (el) => (!el || !board.contains(el) ? null : el.id ? '#' + el.id : el.dataset.on ? '[data-on="' + el.dataset.on + '"]' : el.dataset.id ? '#hand [data-id="' + el.dataset.id + '"]' : null);
// Where each card is now, so it can slide from there.
function positions() {
  const at = new Map();
  board.querySelectorAll('[data-id],.group [data-card]').forEach((el) => at.set(Number(el.dataset.id || el.dataset.card), el.getBoundingClientRect()));
  return at;
}
const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
function slide(was, from) {
  if (calm && calm.matches) return;
  board.querySelectorAll('[data-id],.group [data-card]').forEach((el) => {
    const id = Number(el.dataset.id || el.dataset.card), start = from[id] || was.get(id);
    if (!start || !start.width || !el.animate) return;
    const now = el.getBoundingClientRect(), dx = start.left - now.left, dy = start.top - now.top;
    if (!now.width || Math.hypot(dx, dy) < 3) return;
    el.style.zIndex = 5;
    const done = () => { el.style.zIndex = ''; };
    const run = el.animate([{ transformOrigin: '0 0', transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + start.width / now.width + ')' }, { transformOrigin: '0 0', transform: 'none' }], { duration: 280, easing: 'ease-out' });
    run.onfinish = run.oncancel = done;
  });
}

/* Your turn */

function say(text) { msg = text; draw(); }
function clear() { picked = null; hinted = null; }
function commit(next, text, from) {
  clear();
  game = next;
  rethink();
  save();
  msg = text;
  draw(from);
  if (game.stage === 'over') { timer = setTimeout(showEnd, 1400); return; }
  if (game.turn === 1) timer = setTimeout(computer, 900);
}
const rectOf = (id) => $(id).getBoundingClientRect();
function whatNow() {
  if (!game.down[0] && R.layFor(game)) return 'You have it all! Press Lay down.';
  const n = R.addable(game).length;
  if (n) return (n === 1 ? 'One of your cards fits' : cap(NUMBERS[n]) + ' of your cards fit') + ' on the table. Press Add.';
  return 'Now tap a card to throw away.';
}
function takeFrom(where) {
  if (!mine()) return;
  if (game.stage === 'play') return say('You have your card. ' + whatNow());
  const start = rectOf(where), next = R.take(game, where), id = next.drew;
  news = [];
  game = next;
  commit(next, 'You took ' + the(id) + '. ' + whatNow(), { [id]: start });
}
function tapCard(id) {
  if (!mine() || !game.hands[0].includes(id)) return;
  if (game.stage === 'draw') return say('Take a card first. Tap the deck or the face-up card.');
  hinted = null;
  if (picked === id) { picked = null; return say(whatNow()); }
  picked = id;
  if (R.spots(game, id).length) return say(cap(the(id)) + ' fits on the table. Press Add it.');
  if (!R.canDiscard(game, id)) { picked = null; return say('You just picked that one up, so it stays for this turn.'); }
  if (R.isJoker(id)) return say('That’s a joker, and it can stand for any card. Throw it away?');
  say('Throw away ' + the(id) + '?' + (useful().includes(id) ? ' It’s part of your goal.' : ''));
}
function throwAway(id) {
  const next = R.discard(game, id);
  commit(next, next.stage === 'over' ? (next.result.out === 0 ? 'You’re out of cards!' : 'The deck ran out, so this round is over.') : 'You threw away ' + the(id) + '.');
}
function addOne(id, on, end) {
  const next = R.add(game, id, on, end);
  game = next;
  commit(next, next.stage === 'over' ? 'You’re out of cards!' : 'You added ' + the(id) + '. ' + whatNow());
}
function tapGroup(on) {
  if (!mine()) return;
  if (!game.down[0]) return say('You can add cards here once your own goal is down.');
  if (game.stage === 'draw') return say('Take a card first. Tap the deck or the face-up card.');
  const spot = picked === null ? null : R.spots(game, picked).find((s) => s.on === on);
  if (spot) return addOne(picked, on, spot.end);
  say(picked === null ? 'Tap one of your cards first, then the place it goes.' : cap(the(picked)) + ' doesn’t fit there.');
}
$('throw').addEventListener('click', () => { if (mine() && picked !== null && R.canDiscard(game, picked)) throwAway(picked); });
$('lay').addEventListener('click', () => {
  if (!mine() || game.stage !== 'play') return;
  if (!game.down[0]) {
    if (!R.layFor(game)) return;
    const next = R.layDown(game);
    game = next;
    return commit(next, next.stage === 'over' ? 'You laid down every card you had!' : 'Your goal is down! ' + whatNow());
  }
  if (picked !== null) { const spot = R.spots(game, picked)[0]; if (spot) return addOne(picked, spot.on, spot.end); }
  const steps = R.addable(game);
  if (!steps.length) return;
  let next = game;
  for (const s of steps) next = R.add(next, s.id, s.on, s.end);
  game = next;
  commit(next, next.stage === 'over' ? 'You’re out of cards!' : 'You added ' + (steps.length === 1 ? the(steps[0].id) : count(steps.length, 'card')) + '. ' + whatNow());
});
$('sort').addEventListener('click', () => {
  sorting = SORTS[(SORTS.indexOf(sorting) + 1) % SORTS.length];
  store(SORT, sorting);
  say({ goal: 'Sorted by what goes together.', number: 'Sorted by number.', suit: 'Sorted by suit.' }[sorting] + (mine() ? ' ' + (game.stage === 'draw' ? 'Your turn. Take a card.' : whatNow()) : ''));
});

/* Hints come from the hard player, looking only at what you can see. */

$('hint').addEventListener('click', () => {
  if (!mine()) return;
  clear();
  const view = R.seen(game, 0), top = last(game.pile);
  if (game.stage === 'draw') {
    hinted = R.chooseTake(view, 'hard', chance);
    if (hinted === 'deck') return say('Take one from the deck. ' + cap(the(top)) + (game.down[0] ? ' doesn’t fit on the table.' : ' doesn’t get you closer.'));
    if (R.isJoker(top)) return say('Take the joker! It can stand for any card.');
    if (game.down[0]) return say('Take ' + the(top) + '. It fits on the table.');
    const n = blanks(R.bestPlan(view.hand.concat(top), view.goal));
    return say('Take ' + the(top) + '. ' + (n ? 'Then you’d need only ' + count(n, 'more card') + '.' : 'Then you can lay down!'));
  }
  if (R.layFor(game)) return say('You have everything this round asks for! Press Lay down.');
  const steps = R.addable(game);
  if (steps.length) {
    const s = steps[0], g = game.table[s.on];
    picked = s.id;
    if (g) return say(cap(the(s.id)) + ' goes with ' + (g.owner ? 'the computer’s ' : 'your ') + (g.kind === 'set' ? PLURALS[g.rank] : 'run of ' + SUITS[g.suit]) + '. Press Add it.');
  }
  const id = R.chooseDiscard(view, 'hard', chance);
  picked = id;
  say('I’d throw away ' + the(id) + '. ' + (game.down[0] ? (game.hands[0].length === 1 ? 'Then you’re out!' : 'It’s worth the most points left in your hand.') : useful().includes(id) ? 'The others get you there sooner.' : 'You don’t need it for your goal.'));
});

/* The computer's turn. It chooses from R.seen(game, 1), which holds nothing it shouldn't know. */

let story = [];
function computer() {
  if (game.turn !== 1 || game.stage === 'over') return;
  const start = $('them').getBoundingClientRect(), from = (ids) => Object.fromEntries(ids.map((id) => [id, { left: start.left + 40, top: start.top + 10, width: size.m }]));
  if (game.stage === 'draw') {
    const where = R.chooseTake(R.seen(game, 1), game.level, chance), top = last(game.pile);
    story = where === 'pile' ? ['took ' + the(top)] : [];
    return commit(R.take(game, where), where === 'pile' ? 'The computer took ' + the(top) + '.' : 'The computer took a card from the deck.');
  }
  if (R.layFor(game)) {
    const next = R.layDown(game);
    news = [].concat(...next.table.filter((g) => g.owner === 1).map((g) => g.cards));
    story.push('laid down its goal');
    return commit(next, 'The computer laid down ' + goalText(R.goalNow(game)) + '.', from(news));
  }
  const steps = R.addable(game);
  if (steps.length) {
    let next = game;
    for (const s of steps) next = R.add(next, s.id, s.on, s.end);
    const ids = steps.map((s) => s.id);
    news = news.concat(ids);
    const text = 'added ' + (ids.length === 1 ? 'a card' : count(ids.length, 'card'));
    story.push(text);
    return commit(next, 'The computer ' + text + '.', from(ids));
  }
  const id = R.chooseDiscard(R.seen(game, 1), game.level, chance), next = R.discard(game, id);
  story.push('threw away ' + the(id));
  // The last message tells the turn again, in short: what it laid down or added matters more than what it took.
  const main = story.find((s) => s.startsWith('laid')) || story.find((s) => s.startsWith('added')) || story[0];
  const did = 'The computer ' + (main !== last(story) ? main + ' and ' : '') + last(story) + '. ';
  commit(next, next.stage === 'over' ? (next.result.out === 1 ? 'The computer is out of cards.' : 'The deck ran out, so this round is over.') : did + 'Your turn.', from([id]));
}

/* The score window: after each round, and any time the score is tapped */

function scoreTable(done) {
  const g = game, goals = R.LENGTHS[g.length].map(R.goalOf), sums = R.totals(g);
  const rows = goals.map((goal, i) => {
    const a = g.scores[0][i], b = g.scores[1][i], now = i === g.round;
    return '<tr' + (now ? ' class="now"' : '') + '><th scope="row"><span>' + (i + 1) + '.</span> ' + cap(goalText(goal)) + '</th><td>' + (a === undefined ? '' : a) + '</td><td>' + (b === undefined ? '' : b) + '</td></tr>';
  }).join('');
  // What this round added, like 12 + 23 = 35.
  const sum = (p) => { const add = last(g.scores[p]); return done && g.round ? '<small>' + (sums[p] - add) + ' + ' + add + ' =</small>' : ''; };
  return '<table class="sum"><thead><tr><th scope="col">Round</th><th scope="col">You</th><th scope="col">Computer</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><th scope="row">Total<small>Lowest wins</small></th><td>' + sum(0) + sums[0] + '</td><td>' + sum(1) + sums[1] + '</td></tr></tfoot></table>';
}
function leftHtml(p) {
  const ids = game.hands[p].slice().sort(R.byRank), n = game.result.points[p];
  return '<section><h3>' + (p ? 'The computer' : 'You') + ' <span>' + (ids.length ? '+ ' + count(n, 'point') : 'No cards left, so no points') + '</span></h3>' + (ids.length ? '<div class="left" role="img" aria-label="' + ids.map(R.nameOf).join(', ') + '">' + ids.map((id) => mini(id)).join('') + '</div>' : '') + '</section>';
}
function showEnd() {
  if (game.stage !== 'over' || $('end').open) return;
  const { out } = game.result, winner = R.champion(game);
  $('end-title').textContent = winner === null ? (out === 0 ? 'You went out!' : out === 1 ? 'The computer went out' : 'The deck ran out') : winner === 0 ? 'You won the game!' : winner === 1 ? 'The computer won this game' : 'It’s a tie!';
  $('end-body').innerHTML = '<p>' + (out === null ? 'Nobody got rid of every card, so you both count what’s left.' : 'Cards left in your hand count against you.') + '</p>' + leftHtml(0) + leftHtml(1) + scoreTable(true);
  const over = winner !== null;
  $('end-next').textContent = over ? 'Play again' : 'Next round';
  $('end-other').hidden = !over;
  $('end').classList.toggle('four', four.checked);
  show('end');
}
$('end-next').addEventListener('click', () => { const over = R.champion(game) !== null; $('end').close(); deal(over ? R.newGame(game.level, game.length, below) : R.nextRound(game, below)); });
$('end-other').addEventListener('click', () => { $('end').close(); ask(); });
// Esc shouldn't leave a finished round on the table with nothing to press, so the window comes back.
$('end').addEventListener('close', () => { if (game.stage === 'over' && !$('ask').open) showEnd(); });
$('ask').addEventListener('close', () => { if (game.stage === 'over') showEnd(); });
$('score').addEventListener('click', () => { $('card-body').innerHTML = scoreTable(false); show('card'); });

function deal(next) {
  clearTimeout(timer);
  clear();
  news = [];
  plan = null;
  game = next;
  measure();
  const goal = 'This round needs ' + goalText(R.goalNow(next)) + '. ';
  commit(next, goal + (next.turn === 0 ? 'Tap the deck or the face-up card.' : 'The computer goes first.'));
}
function ask() {
  $('len-' + game.length).checked = true;
  const over = R.champion(game) !== null, fresh = !over && !game.round && game.stage === 'draw' && !game.table.length && game.deck.length > R.CARDS - 20;
  $('clears').hidden = over || fresh;
  show('ask');
}
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
  const next = R.newGame(b.dataset.level, $('len-short').checked ? 'short' : 'full', below);
  deal(next);
  $('ask').close();
}));
$('new').addEventListener('click', ask);
$('help-open').addEventListener('click', () => show('help'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* Taps and drags. A card dragged from your hand to the face-up pile is thrown away, and to a set or run it's added.
   The top of the deck or pile dragged down to your hand is taken. A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
board.addEventListener('click', (e) => {
  if (dragged) return;
  const group = e.target.closest('.group'), card = e.target.closest('.card');
  if (group) return tapGroup(Number(group.dataset.on));
  if (!card) return;
  if (card.id === 'deck') return takeFrom('deck');
  if (card.id === 'pile') return game.stage === 'play' && mine() && picked !== null && R.canDiscard(game, picked) ? throwAway(picked) : takeFrom('pile');
  tapCard(Number(card.dataset.id));
});
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  const el = e.target.closest('.card');
  if (!el || !mine()) return;
  const from = el.id || 'hand';
  if (from === 'hand' ? game.stage !== 'play' : game.stage !== 'draw') return;
  held = { el, from, id: Number(el.dataset.id), x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!dragged && Math.hypot(dx, dy) < 8) return;
  if (!dragged) { dragged = true; held.el.classList.add('held'); }
  held.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
const within = (e, id, more = 0) => { const b = $(id).getBoundingClientRect(); return e.clientX >= b.left - more && e.clientX <= b.right + more && e.clientY >= b.top - more && e.clientY <= b.bottom + more; };
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { id, from } = held;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  if (cancelled || !mine()) return draw();
  if (from !== 'hand') return within(e, 'hand', 20) ? takeFrom(from) : draw();
  const onto = game.table.findIndex((g, on) => { const el = board.querySelector('[data-on="' + on + '"]'), b = el && el.getBoundingClientRect(); return b && e.clientX >= b.left - 12 && e.clientX <= b.right + 12 && e.clientY >= b.top - 12 && e.clientY <= b.bottom + 12; });
  if (onto >= 0) { picked = id; return tapGroup(onto); }
  if (within(e, 'piles', 10)) { if (R.canDiscard(game, id)) return throwAway(id); picked = null; return say('You just picked that one up, so it stays for this turn.'); }
  if (within(e, 'ticket') && !game.down[0]) return say(R.layFor(game) ? 'Press Lay down to put your goal on the table.' : 'You can lay down once every place on the ticket is filled.');
  draw();
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

const four = $('four');
four.checked = load(FOUR) === 'yes';
four.addEventListener('change', () => { store(FOUR, four.checked ? 'yes' : 'no'); board.classList.toggle('four', four.checked); });

function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    if (R.isWhole(was)) {
      game = was;
      measure();
      return commit(was, 'Here’s your game. ' + (was.stage === 'over' ? '' : was.turn === 1 ? 'The computer is thinking.' : was.stage === 'play' ? whatNow() : 'Your turn. Take a card.'));
    }
  } catch (e) { /* unreadable save: deal a new game */ }
  deal(R.newGame('easy', 'short', below));
}
resume();
let was = '';
const refit = () => { const now = board.clientWidth + 'x' + board.clientHeight; if (now === was) return; was = now; measure(); draw(); };
if (window.ResizeObserver) new ResizeObserver(refit).observe(board); else addEventListener('resize', refit);
})();
