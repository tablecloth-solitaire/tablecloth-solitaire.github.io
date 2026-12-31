// Draws the game and handles taps, drags and the buttons. The rules and the computer players are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-eights.game.v1', MARKS = 'tablecloth-eights.marks', SORT = 'tablecloth-eights.sort';
const FACE = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const NAMES = ['You', 'Susan', 'Merle', 'Dot'];
const $ = (id) => document.getElementById(id);
// Opening a window puts the keyboard on one of its buttons, which can scroll a tall window down past its own title. Start at the top.
function show(id) { $(id).showModal(); $(id).scrollTop = 0; }
const board = $('board'), last = R.last;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const the = (id) => 'the ' + R.nameOf(id);
const an = (rank) => ([0, 7].includes(rank) ? 'an ' : 'a ') + R.RANKS[rank];
const count = (n, what) => n + ' ' + what + (n === 1 ? '' : 's');
const oneOf = (suit) => 'a ' + R.SUITS[suit].slice(0, -1);

let game, msg = '', past = null, fresh = [], hinted = null, sure = false, asking = null, timer = 0, next = null, did = [], spin = 0, facing = null;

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
const mine = () => game.turn === 0 && !game.result;
function stop() { clearTimeout(timer); timer = 0; next = null; }
function later(f, ms) { stop(); next = () => { stop(); f(); }; timer = setTimeout(next, ms); }

/* Pictures of cards */

const pip = (s) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + R.SUITS[s] + '"></use></svg>';
const colorOf = (id) => ' ' + R.SUITS[R.suitOf(id)] + (R.suitOf(id) % 2 ? ' red' : '');
const face = (id) => '<span class="top"><span>' + FACE[R.rankOf(id)] + '</span>' + pip(R.suitOf(id)) + '</span>' + (R.isEight(id) ? '<span class="wild">Wild</span>' : '<span class="pip">' + pip(R.suitOf(id)) + '</span>');
const mini = (id) => '<span class="mini' + colorOf(id) + '"><b>' + FACE[R.rankOf(id)] + '</b>' + pip(R.suitOf(id)) + '</span>';

/* Sizes. The hand gets the most room: it tries one to five rows, side by side or overlapping, and keeps the one with the biggest cards.
   An overlapped card always shows its number and suit. */

let S = null;
const GAP = 5, LIFT = 9, ACROSS = 0.6, DOWN = 0.62, RATIO = 1.4;
function layHand(n, W, H) {
  let best = null;
  for (let rows = 1; rows <= Math.min(5, n); rows++) {
    const per = Math.ceil(n / rows);
    for (const tight of [0, 1]) for (const deep of [0, 1]) {
      if ((tight && per < 2) || (deep && rows < 2)) continue;
      const wide = tight ? W / (1 + (per - 1) * ACROSS) : (W + GAP) / per - GAP;
      const tall = (deep ? H / (1 + (rows - 1) * DOWN) : (H + GAP) / rows - GAP) / RATIO;
      const w = Math.floor(Math.min(wide, tall, 122)), good = w * (tight ? 0.88 : 1) * (deep ? 0.88 : 1);
      if (!best || good > best.good + 0.5) best = { good, w, rows, per };
    }
  }
  const { w, rows, per } = best, h = Math.round(w * RATIO);
  return { w, rows, per, h, step: Math.floor(Math.min(w + GAP, per > 1 ? (W - w) / (per - 1) : w) * 10) / 10, rise: Math.floor(Math.min(h + GAP, rows > 1 ? (H - h) / (rows - 1) : h)) };
}
function measure() {
  const W = board.clientWidth, H = board.clientHeight, beside = W > H * 1.45, many = game.players > 2, OPP = many ? 72 : 48, SPACE = 8;
  const upperW = beside ? Math.floor(W * 0.46) : W;
  const D = Math.round(beside ? Math.max(92, Math.min(250, H - OPP - SPACE - 4, upperW * 0.52)) : Math.max(92, Math.min(230, H * 0.35, W * 0.42)));
  S = { W, H, beside, D, q: Math.floor((D - 30) / 2), handW: (beside ? W - upperW - 14 : W) - 6, handH: beside ? H - LIFT - 4 : H - OPP - D - 2 * SPACE - LIFT - 4 };
  board.className = 'board' + (beside ? ' beside' : '') + (many ? ' many' : '');
  board.style.setProperty('--d', D + 'px');
  board.style.setProperty('--q', S.q + 'px');
}

/* Drawing. Everything on the table is drawn again after each step, and cards that moved slide from where they were. */

const SORTS = { suit: R.bySuit, number: R.byRank };
let sorting = load(SORT) === 'number' ? 'number' : 'suit';
// Where each player sits round the tray, in degrees from the top. You're at the bottom.
const SEATS = { 2: [180, 0], 3: [180, -38, 38], 4: [180, -38, 0, 38] };
function turnTray() {
  const to = SEATS[game.players][game.result && game.result.winner !== null ? game.result.winner : game.turn];
  if (facing === null) spin = to;
  else if (to !== facing) {
    let by = (to - facing + 720) % 360; // clockwise, or the other way round after an ace
    if (game.dir < 0) by -= 360;
    spin += by;
  }
  facing = to;
  $('tray').style.transform = 'rotate(' + spin + 'deg)';
  $('tray').classList.toggle('arrows', game.aces && game.players > 2);
  $('ring').setAttribute('transform', game.dir < 0 ? 'translate(200 0) scale(-1 1)' : '');
}
function signHtml() {
  const g = game, rank = R.rankOf(last(g.pile)), eight = rank === R.EIGHT;
  if (g.owed) return '<p>Play a 2, or</p><strong class="take">Take ' + g.owed + '</strong><p>' + (g.owed > 2 ? 'The twos add up' : 'A two was played') + '</p>';
  return '<p>' + (eight ? 'The suit is now' : 'Play') + '</p><strong class="' + (g.suit % 2 ? 'red' : '') + '">' + pip(g.suit) + cap(R.SUITS[g.suit]) + '</strong><p>' + (eight ? 'or another 8' : 'or ' + an(rank) + ', or an 8') + '</p>';
}
function draw(from = {}) {
  const g = game, places = positions(), focus = keyOf(document.activeElement), on = mine();
  // The others at the table
  $('them').innerHTML = NAMES.slice(1, g.players).map((name, i) => {
    const p = i + 1, n = g.hands[p].length, w = 24, step = Math.min(13, (S.beside ? 90 : 120) / Math.max(1, n - 1));
    return '<div class="seat' + (g.turn === p && !g.result ? ' now' : '') + '" id="seat' + p + '"><strong>' + name + '</strong> <span class="' + (n === 1 ? 'one' : '') + '">' + count(n, 'card') + '</span>'
      + (g.players === 2 ? '<span class="backs" aria-hidden="true">' + ('<i style="margin-left:' + (step - w).toFixed(1) + 'px"></i>').repeat(Math.min(n, 30)) + '</span>' : '') + '<em>' + (did[p] || '') + '</em></div>';
  }).join('');
  // The tray: the deck, the played cards, and what to match
  turnTray();
  const top = last(g.pile), open = on ? R.playable(g) : [], stuck = on && !open.length;
  $('deck').className = 'card ' + (g.deck.length ? 'down' : 'none') + (stuck && !g.owed && R.canDraw(g) ? ' ready' : '') + (hinted === 'deck' ? ' hint' : '');
  $('deck').innerHTML = g.deck.length ? '<span class="back"></span><b>' + g.deck.length + '</b>' : '<b>Empty</b>';
  $('deck').setAttribute('aria-label', 'Deck, ' + count(g.deck.length, 'card') + ' left' + (on ? '. Draw a card.' : ''));
  $('pile').className = 'card' + colorOf(top);
  $('pile').dataset.id = top;
  $('pile').innerHTML = face(top);
  $('pile').setAttribute('aria-label', 'Last card played, ' + R.nameOf(top));
  $('sign').className = 'sign' + (g.owed || R.isEight(top) ? ' loud' : '');
  const words = signHtml();
  if ($('sign').innerHTML !== words) $('sign').innerHTML = words;
  // Your hand
  const hand = g.hands[0].slice().sort(SORTS[sorting]), H = hand.length ? layHand(hand.length, S.handW, S.handH) : null;
  if (H) {
    const css = $('hand').style;
    css.setProperty('--w', H.w + 'px');
    css.setProperty('--s', (H.step - H.w).toFixed(1) + 'px');
    css.setProperty('--v', H.rise - H.h + 'px');
  }
  const rows = [];
  // Even rows, the longer ones first.
  for (let i = 0, r = H ? H.rows : 0; r; r--) { const k = Math.ceil((hand.length - i) / r); rows.push(hand.slice(i, i + k)); i += k; }
  $('hand').innerHTML = rows.map((row) => '<div class="row">' + row.map((id) => {
    const can = open.includes(id);
    return '<button type="button" class="card' + colorOf(id) + (can && marks.checked ? ' can' : '') + (R.isEight(id) ? ' eight' : '') + (hinted === id ? ' hint' : '') + (fresh.includes(id) ? ' fresh' : '') + '" data-id="' + id + '" aria-label="Your ' + R.nameOf(id) + (fresh.includes(id) ? ', new' : '') + (can ? ', can be played' : '') + '">' + face(id) + '</button>';
  }).join('') + '</div>').join('');
  slide(places, from);
  if (focus) { const el = board.querySelector(focus); if (el) el.focus({ preventScroll: true }); }
  // The words and buttons
  const sums = R.totals(g);
  $('score').innerHTML = NAMES.slice(0, g.players).map((name, p) => '<span>' + name + ' <strong>' + sums[p] + '</strong></span>').join('') + (g.players === 2 ? '<u>Scores</u>' : '');
  $('undo').disabled = !past;
  $('hint').disabled = !on;
  const d = $('draw');
  d.textContent = g.owed && on ? 'Take ' + g.owed : on && R.mustPass(g) ? 'Pass' : 'Draw';
  d.disabled = !on;
  d.classList.toggle('glad', stuck);
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
  $('msg').className = msg.length > 98 ? 'long longer' : msg.length > 78 ? 'long' : '';
}
const keyOf = (el) => (!el || !board.contains(el) ? null : el.id ? '#' + el.id : el.dataset.id ? '#hand [data-id="' + el.dataset.id + '"]' : null);
// Where each card is now, so it can slide from there.
function positions() {
  const at = new Map();
  board.querySelectorAll('[data-id]').forEach((el) => at.set(Number(el.dataset.id), el.getBoundingClientRect()));
  return at;
}
const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
function slide(was, from) {
  if (calm && calm.matches) return;
  board.querySelectorAll('[data-id]').forEach((el) => {
    const id = Number(el.dataset.id), start = from[id] || was.get(id);
    if (!start || !start.width || !el.animate) return;
    const now = el.getBoundingClientRect(), dx = start.left - now.left, dy = start.top - now.top;
    if (!now.width || Math.hypot(dx, dy) < 3) return;
    el.style.zIndex = 5;
    const done = () => { el.style.zIndex = ''; };
    const run = el.animate([{ transformOrigin: '0 0', transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + start.width / now.width + ')' }, { transformOrigin: '0 0', transform: 'none' }], { duration: 300, easing: 'ease-out' });
    run.onfinish = run.oncancel = done;
  });
}

/* Your turn */

function say(text) { msg = text; draw(); }
function clear() { hinted = null; sure = false; }
// What you can do now, in a few words.
function whatNow() {
  const n = R.playable(game).length;
  if (game.owed) return n ? 'Play a two, or take ' + game.owed + ' cards.' : 'Take ' + game.owed + ' cards.';
  if (n) return n === 1 ? 'You have one card that fits.' : 'Pick a card to play.';
  return R.canDraw(game) ? 'Nothing fits, so draw a card.' : 'Nothing fits, and there’s nothing to draw. Press Pass.';
}
// What a card just played does to the others, if anything.
function effect(id) {
  const g = game, eight = R.isEight(id), bits = [];
  if (g.result) return '';
  if (eight) bits.push('the suit is now ' + R.SUITS[g.suit]);
  if (g.skipped !== null && g.skipped !== undefined) bits.push(NAMES[g.skipped] + (g.skipped ? ' misses' : ' miss') + ' a turn');
  if (R.turnsBack(g, id)) bits.push('play goes the other way now');
  if (g.owed && g.turn) bits.push(NAMES[g.turn] + ' has to play a two or take ' + g.owed);
  return bits.length ? cap(bits.join(', and ')) + '. ' : '';
}
const note = (id) => 'Played ' + FACE[R.rankOf(id)] + pip(R.suitOf(id));
function markSkip() { if (game.skipped) did[game.skipped] = 'Missed a turn'; }
function onward(text, from, ms) {
  save();
  msg = text;
  draw(from);
  if (game.result) return later(showEnd, 1500);
  if (game.turn) later(computer, ms);
}
function playMine(id, suit) {
  const was = { game, fresh, did: did.slice() };
  clear();
  game = R.play(game, id, suit);
  past = was;
  fresh = [];
  markSkip();
  const start = 'You played ' + the(id) + '. ' + effect(id);
  onward(game.result ? 'That was your last card!' : mine() ? start + 'Go again. ' + whatNow() : start, {}, 1700);
}
function tapCard(id) {
  if (!game.hands[0].includes(id)) return;
  if (!mine()) return;
  if (!R.canPlay(game, id)) {
    clear();
    const rank = R.rankOf(last(game.pile));
    return say(cap(the(id)) + ' doesn’t fit. ' + (game.owed ? whatNow() : 'You need ' + oneOf(game.suit) + (rank === R.EIGHT ? ' or an 8.' : ', ' + an(rank) + (rank === R.EIGHT ? '.' : ' or an 8.'))));
  }
  if (!R.isEight(id)) return playMine(id);
  if (game.hands[0].length === 1) return playMine(id, R.suitOf(id));
  ask8(id);
}
// Pick the suit after an eight. The buttons say how many of each you hold.
function ask8(id) {
  const n = R.countSuits(game.hands[0]), tip = hinted === id && asking && asking.id === id ? asking.tip : null;
  asking = { id };
  $('suits').innerHTML = [0, 1, 2, 3].map((s) => '<button type="button" class="plain' + (s % 2 ? ' red' : '') + (tip === s ? ' tip' : '') + '" data-suit="' + s + '">' + pip(s) + '<span>' + cap(R.SUITS[s]) + '<small>' + (n[s] ? 'You have ' + n[s] : 'You have none') + '</small></span></button>').join('');
  show('suit');
}
$('suits').addEventListener('click', (e) => {
  const b = e.target.closest('[data-suit]');
  if (!b || !asking) return;
  const { id } = asking;
  asking = null;
  $('suit').close();
  if (mine() && R.canPlay(game, id)) playMine(id, Number(b.dataset.suit));
});
function drawMine() {
  if (!mine()) return;
  const start = $('deck').getBoundingClientRect(), before = game.hands[0], ok = R.playable(game), owed = game.owed;
  if (owed) {
    clear();
    past = null;
    game = R.pay(game, below);
    fresh = game.hands[0].filter((x) => !before.includes(x));
    return onward('You took ' + count(fresh.length, 'card') + ', and that’s your turn.', Object.fromEntries(fresh.map((x) => [x, start])), 1700);
  }
  if (R.mustPass(game)) { clear(); past = null; game = R.pass(game); return onward(game.result ? 'Nobody can move, so this hand is over.' : 'You passed.', {}, 1300); }
  if (!R.canDraw(game)) return say('There’s nothing left to draw. ' + whatNow());
  if (ok.length && !sure) { hinted = null; sure = true; return say((ok.length === 1 ? cap(the(ok[0])) + ' fits.' : 'You have ' + ok.length + ' cards that fit.') + ' To draw anyway, press Draw again.'); }
  clear();
  past = null;
  const more = game.drew, empty = !game.deck.length;
  game = R.draw(game, below);
  const id = last(game.hands[0]);
  fresh = more ? fresh.concat(id) : [id];
  onward((empty ? SHUFFLED : '') + 'You drew ' + the(id) + '. ' + (R.canPlay(game, id) ? 'It fits!' : ok.length ? 'You can still play.' : R.canDraw(game) ? 'It doesn’t fit, so draw again.' : whatNow()), { [id]: start });
}
const SHUFFLED = 'The deck ran out, so the played cards were shuffled. ';
$('draw').addEventListener('click', drawMine);
$('undo').addEventListener('click', () => {
  if (!past) return;
  stop();
  clear();
  ({ game, fresh, did } = past);
  past = null;
  save();
  say('Taken back. ' + whatNow());
});
$('sort').addEventListener('click', () => {
  sorting = sorting === 'suit' ? 'number' : 'suit';
  store(SORT, sorting);
  say('Sorted by ' + sorting + '.' + (mine() ? ' ' + whatNow() : ''));
});

/* Hints come from the hard player, looking only at what you can see. */

$('hint').addEventListener('click', () => {
  if (!mine()) return;
  clear();
  const m = R.choose(R.seen(game), 'hard', below);
  if (!m) { hinted = game.owed || !R.canDraw(game) ? null : 'deck'; return say(whatNow()); }
  hinted = m.id;
  const rest = R.countSuits(game.hands[0].filter((x) => x !== m.id));
  if (game.hands[0].length === 1) return say('Play ' + the(m.id) + ', and you’re out!');
  if (R.isEight(m.id)) {
    asking = { id: m.id, tip: m.suit };
    return say('Play ' + the(m.id) + ' and ask for ' + R.SUITS[m.suit] + '. ' + (rest[m.suit] ? 'You have ' + rest[m.suit] + ' of those.' : ''));
  }
  const s = R.suitOf(m.id), why = game.owed ? 'Then the next player takes ' + (game.owed + 2) + '.'
    : game.queens && R.rankOf(m.id) === R.QUEEN ? 'The next player misses a turn.'
    : game.twos && R.rankOf(m.id) === R.TWO ? 'The next player takes two cards.'
    : rest[s] > 1 ? 'You have ' + rest[s] + ' more ' + R.SUITS[s] + ' to follow it.'
    : R.pointsOf(m.id) === 10 ? 'It would cost you 10 points if you got stuck with it.' : 'It’s your best card for now.';
  say('Play ' + the(m.id) + '. ' + why);
});

/* The computer players, one step at a time, slow enough to follow. They choose from R.seen(game), which holds nothing they shouldn't know. */

function computer() {
  const p = game.turn;
  if (!p || game.result) return;
  past = null;
  clear();
  const m = R.choose(R.seen(game), game.level, below), box = $('seat' + p).getBoundingClientRect(), from = (id) => ({ [id]: { left: box.left + 30, top: box.top + 6, width: 24 } });
  const pause = 1500, end = () => (!mine() ? '' : 'Your turn. ' + (game.owed || !R.canDraw(game) ? whatNow() : R.playable(game).length ? '' : 'Nothing fits, so draw.'));
  if (m) {
    const before = NAMES[p] + (game.drew ? ' drew ' + count(game.drew, 'card') + ' and played ' : ' played ');
    game = R.play(game, m.id, m.suit);
    did[p] = note(m.id);
    markSkip();
    return onward(before + the(m.id) + '. ' + (game.result ? NAMES[p] + ' is out of cards.' : effect(m.id) + end()), from(m.id), pause);
  }
  if (game.owed) {
    const n = game.owed;
    game = R.pay(game, below);
    did[p] = 'Took ' + n;
    return onward(NAMES[p] + ' took ' + n + ' cards and lost the turn. ' + end(), {}, pause);
  }
  if (R.canDraw(game)) {
    const empty = !game.deck.length;
    game = R.draw(game, below);
    did[p] = 'Drew ' + game.drew;
    return onward((empty ? SHUFFLED : '') + NAMES[p] + ' has nothing that fits, and draws ' + count(game.drew, 'card') + '.', {}, empty ? 2000 : 650);
  }
  game = R.pass(game);
  did[p] = 'Passed';
  onward(game.result ? 'Nobody can move, so this hand is over.' : NAMES[p] + ' can’t play or draw, and passes. ' + end(), {}, pause);
}

/* The score window: after each hand, and any time the score is tapped */

function scoreTable(done) {
  const g = game, sums = R.totals(g), who = NAMES.slice(0, g.players), n = g.scores[0].length;
  const rows = Array.from({ length: n }, (_, i) => '<tr' + (done && i === n - 1 ? ' class="now"' : '') + '><th scope="row">Hand ' + (i + 1) + '</th>' + g.scores.map((s) => '<td>' + s[i] + '</td>').join('') + '</tr>').join('');
  // What this hand added, like 12 + 23 = 35.
  const sum = (p) => (done && n > 1 && last(g.scores[p]) ? '<small>' + (sums[p] - last(g.scores[p])) + ' + ' + last(g.scores[p]) + ' =</small>' : '');
  return '<table class="sum"><thead><tr><td></td>' + who.map((x) => '<th scope="col">' + x + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody><tfoot><tr><th scope="row">Total</th>' + sums.map((x, p) => '<td>' + sum(p) + x + '</td>').join('') + '</tr></tfoot></table>';
}
function showEnd() {
  if (!game.result || $('end').open) return;
  const { winner, gain, points, out } = game.result, champ = R.champion(game), over = champ !== null, others = points.map((x, p) => p).filter((p) => p !== winner);
  $('end-title').textContent = over ? (champ ? NAMES[champ] + ' won the game' : 'You won the game!') : winner === null ? 'Nobody won this hand' : winner ? NAMES[winner] + ' won this hand' : 'You won this hand!';
  const how = !out ? (winner === null ? 'Nobody could move, and the lowest hands were equal. No points this time.' : 'Nobody could move, so the lowest hand wins the difference: ' + count(gain, 'point') + '.')
    : (winner ? NAMES[winner] + ' gets' : 'You get') + ' the points left in ' + (others.length > 1 ? 'the other hands' : others[0] ? NAMES[others[0]] + '’s hand' : 'your hand') + ': ' + (others.length > 1 ? others.map((p) => points[p]).join(' + ') + ' = ' : '') + gain + '.';
  const hands = (out ? others : points.map((x, p) => p)).map((p) => '<section><h3>' + NAMES[p] + ' <span>' + count(points[p], 'point') + '</span></h3><div class="left" role="img" aria-label="' + game.hands[p].map(R.nameOf).join(', ') + '">' + game.hands[p].slice().sort(R.bySuit).map(mini).join('') + '</div></section>').join('');
  $('end-body').innerHTML = '<p>' + how + '</p>' + hands + scoreTable(true) + (over ? '' : '<p class="goal">First to ' + R.targetOf(game.players) + ' wins.</p>');
  $('end-next').textContent = over ? 'Play again' : 'Next hand';
  $('end-other').hidden = !over;
  show('end');
}
const settings = () => ({ level: game.level, players: game.players, twos: game.twos, queens: game.queens, aces: game.aces });
$('end-next').addEventListener('click', () => { const over = R.champion(game) !== null; $('end').close(); deal(over ? R.newGame(settings(), below) : R.nextHand(game, below)); });
$('end-other').addEventListener('click', () => { $('end').close(); ask(); });
// Esc shouldn't leave a finished hand on the table with nothing to press, so the window comes back.
$('end').addEventListener('close', () => { if (game.result && !$('ask').open) showEnd(); });
$('ask').addEventListener('close', () => { if (game.result) showEnd(); });
$('score').addEventListener('click', () => {
  const extras = [game.twos && 'twos', game.queens && 'queens', game.aces && game.players > 2 && 'aces'].filter(Boolean);
  $('card-body').innerHTML = scoreTable(false) + '<p class="goal">First to ' + R.targetOf(game.players) + ' wins. ' + LEVELS[game.level] + (extras.length ? ', with special ' + extras.join(' and ') : ', classic rules') + '.</p>';
  show('card');
});

function deal(g) {
  stop();
  clear();
  past = null;
  fresh = [];
  did = [];
  facing = null;
  game = g;
  measure();
  onward((g.hand ? '' : R.dealOf(g.players) + ' cards each. ') + (g.turn ? NAMES[g.turn] + ' goes first.' : 'You go first. ' + whatNow()), {}, 1800);
}
function ask() {
  $('with-' + (game.players - 1)).checked = true;
  for (const x of ['twos', 'queens', 'aces']) $(x).checked = game[x];
  acesFit();
  $('clears').hidden = R.champion(game) !== null || (!game.hand && game.pile.length < 2);
  show('ask');
}
const wanted = () => ($('with-1').checked ? 2 : $('with-2').checked ? 3 : 4);
// Turning play around does nothing with two at the table.
function acesFit() { const off = wanted() === 2; $('aces').disabled = off; $('aces').closest('label').classList.toggle('off', off); }
document.querySelectorAll('input[name=with]').forEach((r) => r.addEventListener('change', acesFit));
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
  deal(R.newGame({ level: b.dataset.level, players: wanted(), twos: $('twos').checked, queens: $('queens').checked, aces: $('aces').checked }, below));
  $('ask').close();
}));
$('new').addEventListener('click', ask);
$('help-open').addEventListener('click', () => show('help'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* Taps and drags. A card dragged from your hand to the tray is played, and the top of the deck dragged down to your hand is drawn.
   A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
board.addEventListener('click', (e) => {
  if (dragged) return;
  const card = e.target.closest('.card');
  if (card && card.id === 'deck') return drawMine();
  if (card && card.id === 'pile') return mine() ? say('Match this one: play ' + oneOf(game.suit) + ', ' + (R.isEight(last(game.pile)) ? 'or another 8.' : an(R.rankOf(last(game.pile))) + ' or an 8.')) : undefined;
  if (card) return tapCard(Number(card.dataset.id));
  // While the others play, a tap on the empty table skips the wait.
  if (!mine() && !past && !game.result && next) next();
});
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  const el = e.target.closest('.card');
  if (!el || !mine() || el.id === 'pile') return;
  held = { el, deck: el.id === 'deck', id: Number(el.dataset.id), x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!dragged && Math.hypot(dx, dy) < 8) return;
  if (!dragged) { dragged = true; held.el.classList.add('held'); if (!held.deck) held.el.parentNode.style.zIndex = 40; }
  held.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
const within = (e, id, more = 0) => { const b = $(id).getBoundingClientRect(); return e.clientX >= b.left - more && e.clientX <= b.right + more && e.clientY >= b.top - more && e.clientY <= b.bottom + more; };
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { id, deck } = held;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  $('deck').style.transform = '';
  if (cancelled || !mine()) return draw();
  if (deck) return within(e, 'hand', 20) ? drawMine() : draw();
  // Anywhere up on the table counts as the tray.
  if (within(e, 'round', 24) || within(e, 'sign')) { tapCard(id); if (asking) draw(); return; }
  draw();
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

const marks = $('marks');
marks.checked = load(MARKS) !== 'no';
marks.addEventListener('change', () => { store(MARKS, marks.checked ? 'yes' : 'no'); draw(); });

function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    if (R.isWhole(was)) {
      game = was;
      measure();
      return onward('Here’s your game. ' + (was.result ? '' : was.turn ? 'It’s ' + NAMES[was.turn] + '’s turn.' : 'It’s your turn. ' + whatNow()), {}, 1500);
    }
  } catch (e) { /* unreadable save: deal a new game */ }
  // The very first game: you go first, on easy, with the classic rules.
  let g;
  do g = R.newGame({ level: 'easy', players: 2 }, below); while (g.turn);
  deal(g);
}
resume();
let was = '';
const refit = () => { const now = board.clientWidth + 'x' + board.clientHeight; if (now === was) return; was = now; measure(); draw(); };
if (window.ResizeObserver) new ResizeObserver(refit).observe(board); else addEventListener('resize', refit);
})();
