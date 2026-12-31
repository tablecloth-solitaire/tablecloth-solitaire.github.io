// Draws the table and handles taps, drags and the buttons. The rules and the computer players are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-euchre.game.v1', PLAY = 'tablecloth-euchre.play', HOUSE = 'tablecloth-euchre.house';
const NAMES = ['You', 'Salt', 'Biscuit', 'Pepper'], TEAMS = ['you and Biscuit', 'Salt and Pepper'];
const FACE = ['9', '10', 'J', 'Q', 'K', 'A'], LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
// How long each card stays before the next one, and each finished trick, in thousandths of a second. 0 waits for a tap.
const PACE = { wait: [1500, 0], steady: [1200, 2200], quick: [600, 1100] };
const $ = (id) => document.getElementById(id);
// Opening a window puts the keyboard on one of its buttons, which can scroll a tall window down past its own title.
function show(id) { $(id).showModal(); $(id).scrollTop = 0; }
const pip = (s) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + R.SUITS[s] + '"></use></svg>';
const board = $('board'), the = (id) => 'the ' + R.nameOf(id), cap = (t) => t[0].toUpperCase() + t.slice(1);
const suit = (s) => R.SUITS[s], one = (s) => R.SUITS[s].slice(0, -1);
const verb = (seat, you, other) => NAMES[seat] + ' ' + (seat ? other : you);
const pts = (n) => n + (n === 1 ? ' point' : ' points');

let game, msg = '', picked = null, aim = null, alone = false, fresh = false, peek = 0, timer = 0, next = null, fast = false, hush = 0, hinted = null;

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const read = (key, plain) => { try { const o = JSON.parse(load(key)); return { ...plain, ...Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => typeof v === typeof plain[k])) }; } catch (e) { return plain; } };
const save = () => store(SAVE, R.pack(game));
const how = read(PLAY, { pace: 'steady', marks: true, twice: false, triumph: false });
if (!Object.hasOwn(PACE, how.pace)) how.pace = 'steady';

// A fair whole number from 0 to n - 1, from the browser's own random source.
function below(n) {
  const top = Math.floor(4294967296 / n) * n, box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= top);
  return box[0] % n;
}
const chance = () => Math.random(); // only for the computer players' thinking, never for the cards
const mine = () => game.turn === 0 && ['trade', 'first', 'second', 'discard', 'play'].includes(game.phase);
const calling = () => game.phase === 'first' || game.phase === 'second';

/* The cards. There is one element for each, and they stay in the page, so a card can slide from place to place. */

const cards = Array.from({ length: R.DECK }, (_, id) => {
  const s = R.suitOf(id), el = document.createElement('div');
  el.innerHTML = '<button type="button"><b>' + FACE[R.rankOf(id)] + '</b><span class="small">' + pip(s) + '</span><span class="large">' + pip(s) + '</span><span class="band"></span></button><div class="back"></div><span class="pill" aria-hidden="true"></span>';
  const button = el.firstChild;
  button.addEventListener('click', () => { if (!dragged) tap(id); });
  $('cards').append(el);
  return { id, el, button, band: el.querySelector('.band'), pill: el.querySelector('.pill'), base: 'card' + (s % 2 ? ' red' : '') };
});
// With "Don't say trump" checked, every word on its way to the screen or a screen reader goes through here. Triumph is what the old games called it.
const word = (t) => (!how.triumph ? t : t.replace(/you can trump them/g, 'you can triumph').replace(/(its suit|to pick|side that called) trump\b/g, '$1 the triumph').replace(/\b([Tt])rump(s?)\b/g, '$1riumph$2'));
const text = (el, t) => { t = word(t); if (el.textContent !== t) el.textContent = t; };
const html = (el, t) => { t = word(t); if (el.dataset.was !== t) { el.dataset.was = t; el.innerHTML = t; } };

// Works out every size from the room there is. On a phone turned sideways your cards go beside the table instead of under it.
let S = null;
const TALL = 1.36, SHORT = 1.16;
function measure() {
  const W = board.clientWidth, H = board.clientHeight, wide = H < 330 && W > H * 1.7;
  const roomy = !wide && H > 450, TAG = roomy ? 58 : 26, PILL = 13, GAP = 16, LINE = 28, LIFT = 12, EDGE = 6;
  const room = wide ? W / 2 : W, table = Math.min(room, 620), left = (room - table) / 2, hx = wide ? W / 2 : 0;
  // On a short screen the cards get a little squatter, so they can stay wide.
  const hw = Math.floor(Math.min((room - 2 * EDGE - 4 * 6) / 5, 124, wide ? (H - 124) / SHORT : (H - TAG - PILL - GAP - LINE - LIFT - EDGE) / (3 * SHORT)));
  const hh = Math.floor(Math.max(hw * SHORT, Math.min(hw * TALL, wide ? H - 118 : (H - TAG - PILL - GAP - LINE - LIFT - EDGE) * 0.3)));
  const tall = (wide ? H - TAG - PILL - GAP - 2 : H - TAG - PILL - GAP - LINE - LIFT - EDGE - hh) / 2;
  const w = Math.floor(Math.min(table / 3 - 14, 124, tall / SHORT)), h = Math.floor(Math.min(w * TALL, Math.max(tall, w * SHORT)));
  const spare = Math.max(0, tall - h) * 2, y = TAG + PILL + Math.min(spare * 0.35, 50), mid = left + table / 2, side = Math.min(table / 3, w + 60);
  const line = wide ? H - hh - EDGE - LIFT - LINE : y + 2 * h + GAP + Math.min(spare * 0.2, 24);
  const hand = wide ? H - hh - EDGE : Math.min(H - hh - EDGE, line + LINE + LIFT + Math.min(spare * 0.2, 30));
  const x = mid - w / 2, row = y + (h + GAP) / 2;
  S = { W, H, wide, room, hx, w, h, hw, hh, hand, line, spots: [[x, y + h + GAP], [x - side, row], [x, y], [x + side, row]], minis: [null, [x - side, row + h + 5], [x, 29], [x + side, row + h + 5]], roomy };
  // The box with the call in it: under the turned-up card, or above your cards on a sideways phone
  const rows = H < 420 || wide ? 44 : 52, tallBox = rows * 2 + 8, box = wide ? { x: hx + 6, w: room - 12, y: Math.max(0, line - tallBox - 4) } : { x: Math.max(6, mid - 230), w: Math.min(W - 12, 460), y: line - tallBox - 4 };
  const most = wide ? 2 * h + GAP : box.y - y - 10, uh = Math.min(h, most), uw = Math.min(w, uh / SHORT);
  S.up = [mid - uw / 2, wide ? y + (2 * h + GAP - uh) / 2 : y + Math.max(0, (most - uh) / 2), uw, uh];
  $('call').style.cssText = 'left:' + box.x + 'px;top:' + box.y + 'px;width:' + box.w + 'px;--row:' + rows + 'px';
  const tag = (i, cx, ty, wd) => { $('seat' + i).style.cssText = 'left:' + (cx - wd / 2) + 'px;top:' + ty + 'px;width:' + wd + 'px'; };
  const col = Math.min(table / 3 + 8, 170);
  tag(1, Math.max(col / 2 + 2, mid - side), row - PILL - 48, col);
  tag(3, Math.min(room - col / 2 - 2, mid + side), row - PILL - 48, col);
  tag(2, mid, 0, Math.min(table, 330));
  tag(0, hx + room / 2, line, Math.min(room, 420));
  [0, 1, 2, 3].forEach((i) => { const [l, t] = S.spots[i]; $('spot' + i).style.cssText = 'left:' + l + 'px;top:' + t + 'px;width:' + w + 'px;height:' + h + 'px;border-radius:' + w * 0.1 + 'px'; });
}

// Your cards keep their places while you play, so nothing moves under your finger. They're sorted again only when trump is picked or a card comes in.
let slots = new Map(), slotted = '';
function seat() {
  const hand = game.hands[0], key = game.start.cards.join() + game.trump + (game.phase === 'discard') + !!game.traded;
  if (key === slotted && hand.every((id) => slots.has(id))) return;
  slotted = key;
  const t = game.trump, held = new Set(hand.concat(game.tricks.flatMap((k) => k.cards).concat(game.table).filter((p) => p.seat === 0).map((p) => p.id)));
  // Trumps first, then the other suits with the two colors taking turns.
  const from = t === null ? 0 : t, rank = (s) => (s - from + 4) % 4;
  slots = new Map([...held].sort((a, b) => rank(R.suitNow(a, t)) - rank(R.suitNow(b, t)) || R.power(b, t, R.suitNow(b, t)) - R.power(a, t, R.suitNow(a, t))).map((id, i) => [id, i]));
}

function place(id, x, y, z, w, h, k = {}) {
  const c = cards[id], t = game.trump, right = R.isRight(id, t), left = R.isLeft(id, t), trump = t !== null && R.suitNow(id, t) === t;
  c.el.className = c.base + (k.down ? ' down' : '') + (k.gone ? ' gone' : '') + (k.can ? ' can' : '') + (k.dim ? ' dim' : '') + (id === picked ? ' picked' : '') + (id === aim ? ' glow' : '') + (k.best ? ' best' : '') + (trump ? ' trump' : '') + (right || left ? ' bower' : '') + (h < 112 ? ' tiny' : '');
  c.el.style.cssText = 'left:' + x + 'px;top:' + (id === picked ? y - 10 : y) + 'px;z-index:' + z + ';--cw:' + w + 'px;--ch:' + h + 'px';
  html(c.band, right ? 'Trump<i>highest</i>' : left ? '<span>Now a ' + pip(t) + '</span><i>2nd highest</i>' : trump ? 'Trump' : '');
  c.band.className = 'band' + (t !== null && t % 2 ? ' warm' : '');
  text(c.pill, k.pill || '');
  const live = !!k.live;
  c.button.disabled = !live;
  c.button.setAttribute('aria-hidden', String(!live && !k.label));
  c.button.tabIndex = live ? 0 : -1;
  c.button.setAttribute('aria-label', word(k.label || ''));
}
const known = (id) => R.nameOf(id) + (game.trump === null ? '' : R.isRight(id, game.trump) ? ', the highest trump' : R.isLeft(id, game.trump) ? ', which counts as a ' + one(game.trump) + ', the second highest trump' : R.suitOf(id) === game.trump ? ', trump' : '');
function draw() {
  const g = game, on = mine(), out = R.sitting(g), can = g.phase === 'play' && on ? R.choices(g) : g.phase === 'discard' && on ? g.hands[0] : [], marks = how.marks && on && can.length;
  seat();
  // Cards that are out of play fade out where they were taken.
  const last = g.tricks[g.tricks.length - 1], away = (id, to) => { const [x, y] = to === undefined || to === null ? S.up : S.minis[to] || [S.hx + S.room / 2 - 10, S.line]; place(id, x, y, 1, 22, 30, { gone: true, down: true }); };
  g.tricks.forEach((t) => { if (t !== last || g.phase !== 'trick') t.cards.forEach((p) => away(p.id, t.winner)); });
  const asking = calling() || g.phase === 'trade' || g.phase === 'thrown', [ux, uy, uw, uh] = S.up;
  g.hidden.forEach((id, i) => (asking ? place(id, ux - 9 + i * 3, uy - 3 + i, 2 + i, uw, uh, { down: true }) : away(id)));
  if (!g.took) { if (asking) place(g.up, ux, uy, 8, uw, uh, { down: g.phase === 'second' || g.phase === 'thrown', pill: uh > 110 && (g.phase === 'first' || g.phase === 'trade') ? 'Turned up' : '', label: g.phase === 'first' ? 'Turned up: ' + R.nameOf(g.up) : '' }); else away(g.up); }
  if (g.down !== null) away(g.down, g.dealer);
  // The other three players' hands, face down
  for (const s of [1, 2, 3]) g.hands[s].forEach((id, i) => { const [x, y0] = S.minis[s], y = s === 2 || !(asking || g.phase === 'discard') ? y0 : S.spots[s][1] - 8, mid = (S.w - (g.hands[s].length - 1) * 10 - 20) / 2; place(id, x + mid + i * 10, y, 1 + i, 20, 27, { down: true, dim: s === out, gone: s === 2 && !S.roomy }); });
  // The table, or another look at the last trick
  const show = peek && last ? last.cards : g.table, b = R.best(show, g.trump);
  if (peek) g.table.forEach((p) => away(p.id, p.seat));
  show.forEach((p, i) => { const [x, y] = S.spots[p.seat], win = i === b, done = g.phase === 'trick' || peek; place(p.id, x, y, 40 + i, S.w, S.h, { best: win, pill: win ? (done ? 'Wins' : i ? 'Winning' : 'Led, winning') : i ? '' : 'Led', label: verb(p.seat, 'played ', 'played ') + the(p.id) + (win ? ', winning' : '') }); });
  [0, 1, 2, 3].forEach((s) => { $('spot' + s).hidden = asking || g.phase === 'discard' || s === out || g.phase === 'scored'; });
  // Your hand
  // Six cards, while the dealer picks one to put away, are a little smaller so that every suit shows.
  const n = Math.max(5, slots.size), cw = n > 5 ? Math.min(S.hw, Math.floor((S.room - 12 - 5 * 6) / 6)) : S.hw, ch = Math.round(Math.min(S.hh, cw * 1.5)), step = Math.min(cw + 8, (S.room - 12 - cw) / (n - 1)), x0 = S.hx + (S.room - cw - step * (n - 1)) / 2;
  g.hands[0].forEach((id) => { const i = slots.get(id), ok = can.includes(id); place(id, x0 + i * step, S.hand + (S.hh - ch) / 2, 60 + i, cw, ch, { live: out !== 0, can: marks && ok, dim: out === 0 || (marks && !ok), label: 'Your ' + known(id) + (on && ok ? (g.phase === 'discard' ? ', can be put away' : ', can be played') : '') }); });

  // Who's who
  const said = (s) => { const c = g.calls[s]; return s === out ? 'Sitting out' : g.maker !== null ? '' : c ? 'Passed' : g.turn === s && s ? 'Thinking' : ''; };
  for (const s of [0, 1, 2, 3]) html($('seat' + s), '<strong>' + NAMES[s] + '</strong>' + (s === 2 ? ' <span>your partner</span>' : '') + (s % 2 ? '<br>' : ' ') + (g.dealer === s ? '<em>Dealer</em> ' : s === 2 && said(s) ? '· ' : '') + '<span>' + said(s) + '</span>');
  for (const s of [0, 1, 2, 3]) $('seat' + s).classList.toggle('turn', g.turn === s && !['trick', 'scored', 'thrown'].includes(g.phase));
  const t = g.trump, side = (i, name) => name + ' <strong>' + g.score[i] + '</strong><small>' + (g.won[i] === 1 ? '1 trick' : g.won[i] + ' tricks') + '</small>';
  html($('us'), side(0, 'Us'));
  html($('them'), side(1, 'Them'));
  $('trump').className = t === null ? 'none' : t % 2 ? 'red' : '';
  html($('trump'), t === null ? '<span><strong>Trump</strong><small>Not picked yet</small></span>' : pip(t) + '<span><strong>' + cap(suit(t)) + '</strong><small>' + NAMES[g.maker] + (g.alone ? ', alone' : ' called it') + '</small></span>');
  text($('level'), LEVELS[g.level] + ', first to ' + g.goal);
  drawCall(on);

  const back = g.log.length > 0 && fresh, skip = !g.over && !on && !['scored', 'trick', 'thrown'].includes(g.phase), wait = !g.over && !on && !skip;
  $('undo').disabled = !back;
  $('last').disabled = !g.tricks.length || g.phase === 'trick' || g.phase === 'scored';
  text($('last'), peek ? 'Put back' : 'Last trick');
  const label = g.over ? 'Play again' : skip ? 'Skip ahead' : wait ? 'Go on' : 'Hint';
  // A tap meant for Skip ahead can land just as the button turns into something else, so the new one waits a moment.
  if ($('hint').textContent !== label && $('hint').textContent !== 'Hint') { clearTimeout(hush); hush = setTimeout(() => { hush = 0; }, 600); }
  text($('hint'), label);
  $('hint').disabled = skip && fast;
  $('hint').classList.toggle('glad', wait && !PACE[how.pace][1]);
  text($('msg'), msg);
}
function drawCall(on) {
  const g = game, open = on && (calling() || g.phase === 'trade');
  $('call').hidden = !open;
  document.querySelectorAll('#call .glow').forEach((el) => el.classList.remove('glow'));
  if (!open) return;
  const must = R.mustBeAlone(g, 0), first = g.phase === 'first', trade = g.phase === 'trade', solo = alone || must ? ', alone' : '';
  $('yes').hidden = g.phase === 'second';
  $('yes').textContent = trade ? 'Trade them' : (g.dealer === 0 ? 'Pick it up' : 'Order it up') + solo;
  $('no').hidden = R.mustCall(g);
  $('no').textContent = trade ? 'Keep them' : 'Pass';
  $('suits').hidden = g.phase !== 'second';
  document.querySelectorAll('[data-suit]').forEach((b) => { b.hidden = !R.suits(g).includes(+b.dataset.suit); b.classList.toggle('glow', aim === 'suit' + b.dataset.suit); });
  $('solo').hidden = trade;
  $('alone').checked = alone || must;
  $('alone').disabled = must;
  $('yes').classList.toggle('glow', aim === 'yes');
  $('no').classList.toggle('glow', aim === 'no');
  $('solo').classList.toggle('glow', aim !== null && aim !== 'no' && hinted !== null && hinted.alone === true && !alone && !must);
  $('call').classList.toggle('one', first || trade);
}
function say(words) { msg = words; draw(); }
function clear() { picked = null; aim = null; hinted = null; peek = 0; }
function stop() { clearTimeout(timer); timer = 0; next = null; }
function later(f, ms) { stop(); next = () => { stop(); f(); }; timer = setTimeout(next, ms); }

/* What happens next. go() is called after every step: it asks you, or lets a computer player take a turn after a pause. */

function go(before = '') {
  const g = game, [card, trick] = PACE[how.pace];
  stop();
  save();
  if (g.over) { say(before); later(showEnd, 1500); return; }
  if (g.phase === 'scored') { say(before); later(showEnd, 1300); return; }
  if (g.phase === 'trick' || g.phase === 'thrown') {
    fast = false;
    if (!trick) return say(before + ' Tap Go on.');
    say(before);
    return later(goOn, g.phase === 'thrown' ? trick + 900 : fresh ? Math.max(trick, 1600) : trick);
  }
  if (mine()) { fast = false; return say((before ? before + ' ' : '') + prompt()); }
  say(before || verb(g.turn, 'think', 'is thinking') + '.');
  // After your own card there's always time to take it back.
  later(computer, fast ? 0 : fresh ? Math.max(card, 1500) : card);
}
function prompt() {
  const g = game, led = g.table.length ? R.suitNow(g.table[0].id, g.trump) : null;
  if (g.phase === 'trade') { const l = R.lows(g.hands[0]); return 'You have ' + (l.length > 3 ? 'four ' : 'three ') + R.RANKS[R.rankOf(l[0])] + 's. Trade three for the hidden cards?'; }
  if (g.phase === 'first') {
    if (R.mustBeAlone(g, 0)) return 'Want ' + suit(R.suitOf(g.up)) + ' as trump? You’d have to play alone.';
    return g.dealer === 0 ? 'You dealt. Pick up ' + the(g.up) + '?' : 'Want ' + suit(R.suitOf(g.up)) + ' as trump? ' + NAMES[g.dealer] + ' would get the card.';
  }
  if (g.phase === 'second') return R.mustCall(g) ? 'You’re the dealer, so you have to pick a suit.' : 'Pick any suit but ' + suit(R.suitOf(g.up)) + ', or pass.';
  if (g.phase === 'discard') return 'Tap a card to put away.';
  if (led === null) return 'You lead. Play any card.';
  return R.choices(g).some((id) => R.suitNow(id, g.trump) === led) ? 'Your turn: play a ' + one(led) + '.' : 'You have no ' + suit(led) + ', so play any card.';
}
// Says what somebody just did. was is the game before it.
function told(was, a) {
  const s = was.turn, g = game;
  if (a.do === 'trade') return a.yes ? (s ? NAMES[s] + ' traded three ' + R.RANKS[g.traded.rank] + 's.' : 'Traded.') : '';
  if (a.do === 'pass') return g.phase === 'thrown' ? 'Everyone passed twice, so nobody scores. ' + verb(R.next(g.dealer), 'deal', 'deals') + ' next.' : g.phase === 'second' && was.phase === 'first' ? 'Everyone passed.' : verb(s, 'pass', 'passes') + '.';
  if (a.do === 'call') {
    const what = was.phase === 'first' ? (s === g.dealer ? verb(s, 'pick it up', 'picks it up') : verb(s, 'order it up', 'orders it up')) : verb(s, 'call ', 'calls ') + suit(a.suit);
    return what + (g.alone ? (s ? ' and goes alone!' : ' and go alone!') : was.phase === 'first' ? '. ' + cap(suit(a.suit)) + ' are trump.' : '.');
  }
  if (a.do === 'discard') return s ? NAMES[s] + ' puts a card away.' : '';
  if (g.phase !== 'trick') return s ? NAMES[s] + (was.table.length ? ' plays ' : ' leads ') + the(a.id) + '.' : 'You play ' + the(a.id) + '.';
  const t = g.tricks[g.tricks.length - 1], id = t.cards.find((p) => p.seat === t.winner).id;
  return verb(t.winner, 'win', 'wins') + ' with ' + the(id) + (R.isRight(id, g.trump) ? ', the right bower' : R.isLeft(id, g.trump) ? ', the left bower' : R.suitOf(id) === g.trump ? ', a trump' : '') + (t.winner % 2 ? '.' : '!');
}
function act(a) {
  const was = game;
  clear();
  game = R.act(game, a);
  fresh = was.turn === 0 && a.do !== 'trade' && a.do !== 'sweep';
  if (calling() || game.phase === 'trade' || was.turn === 0) alone = false;
  go(told(was, a));
}
function computer() {
  const g = game;
  if (!next && !g.over && g.turn && !mine()) {
    // Your partner always plays as well as it can. The level is for the other two.
    act(R.choose(R.seen(g, g.turn), g.turn === 2 ? 'hard' : g.level, chance));
  }
}
function goOn() {
  if (game.phase === 'thrown') return deal();
  if (game.phase !== 'trick') return;
  clear();
  fresh = false;
  game = R.act(game, { do: 'sweep' });
  go(game.phase === 'scored' ? 'That’s the end of the hand.' : game.turn ? verb(game.turn, 'lead', 'leads') + ' next.' : '');
}
function deal() {
  clear();
  fresh = false;
  game = R.nextHand(game, below);
  go(verb(game.dealer, 'deal', 'deals') + '.');
}

/* Your turn */

function tap(id) {
  const g = game;
  if (!mine() || !g.hands[0].includes(id)) return;
  if (g.phase === 'discard') return choose(id, () => act({ do: 'discard', id }), 'put away');
  if (g.phase !== 'play') return say(prompt());
  if (!R.choices(g).includes(id)) return refuse(id);
  choose(id, () => act({ do: 'play', id }), 'play');
}
// One tap plays a card, or two if that's switched on. A card is always put away with two, because it's gone for the hand.
function choose(id, then, word) {
  peek = 0;
  if ((!how.twice && word === 'play') || picked === id) return then();
  picked = id;
  aim = null;
  say('Tap it again to ' + word + ' ' + the(id) + '.');
}
function refuse(id) {
  const led = R.suitNow(game.table[0].id, game.trump), ok = R.choices(game);
  picked = null;
  if (R.suitOf(id) === led) return say('Your ' + R.nameOf(id) + ' counts as a ' + one(game.trump) + ' now. Play a ' + one(led) + '.');
  if (ok.length === 1 && R.isLeft(ok[0], game.trump)) return say('Your ' + R.nameOf(ok[0]) + ' counts as a ' + one(led) + ' now, so it has to go.');
  say(cap(suit(led)) + ' were led, and you have ' + (ok.length > 1 ? 'some' : 'one') + ', so play a ' + one(led) + '.');
}
const callSuit = (s) => { if (mine() && calling() && R.suits(game).includes(s)) act({ do: 'call', suit: s, alone: alone || R.mustBeAlone(game, 0) }); };
$('yes').addEventListener('click', () => { if (!mine()) return; if (game.phase === 'trade') act({ do: 'trade', yes: true }); else if (game.phase === 'first') callSuit(R.suitOf(game.up)); });
$('no').addEventListener('click', () => { if (!mine()) return; if (game.phase === 'trade') act({ do: 'trade', yes: false }); else if (calling() && !R.mustCall(game)) act({ do: 'pass' }); });
document.querySelectorAll('[data-suit]').forEach((b) => b.addEventListener('click', () => callSuit(+b.dataset.suit)));
$('alone').addEventListener('change', () => { alone = $('alone').checked; say(alone ? 'Biscuit would sit out. Win all 5 tricks by yourself for 4 points.' : prompt()); });
$('undo').addEventListener('click', () => {
  if (!fresh || !game.log.length) return;
  stop();
  clear();
  fresh = false;
  game = R.back(game);
  save();
  say('Taken back. ' + prompt());
});
$('last').addEventListener('click', () => {
  if (!game.tricks.length) return;
  if (peek) { peek = 0; return say(mine() ? prompt() : msg); }
  peek = 1;
  const t = game.tricks[game.tricks.length - 1];
  // The others wait while you look.
  if (next) { const f = next; later(() => { peek = 0; f(); }, 3500); }
  say('This was the last trick. ' + verb(t.winner, 'won it.', 'won it.'));
});

/* Hints come from the best computer player, looking only at what you can see. */

function hint() {
  const g = game, v = R.seen(g, 0), h = hinted || R.choose(v, 'hard', chance);
  clear();
  hinted = h;
  if (g.phase === 'trade') { aim = 'yes'; return say('I’d trade. Low cards seldom win, and the hidden ones may be better.'); }
  if (calling()) {
    const s = h.do === 'call' ? h.suit : v.suits.map((x) => [R.byHand(v, x), x]).sort((a, b) => b[0] - a[0])[0][1];
    const hand = g.phase === 'first' && g.dealer === 0 ? g.hands[0].concat(g.up) : g.hands[0], n = hand.filter((id) => R.suitNow(id, s) === s).length, aces = hand.filter((id) => R.rankOf(id) === R.ACE && R.suitOf(id) !== s).length;
    const have = (n ? (n === 1 ? 'one trump' : n + ' trumps') : 'no trump') + (aces ? ' and ' + (aces === 1 ? 'an ace' : aces + ' aces') : '');
    if (h.do === 'pass') { aim = 'no'; return say('I’d pass. ' + (g.phase === 'first' ? 'You’d have ' : cap(suit(s)) + ' would be your best, with ') + have + '.'); }
    aim = g.phase === 'first' ? 'yes' : 'suit' + s;
    if (h.alone && !v.mustAlone) return say('I’d call ' + suit(s) + ' and go alone. You’d have ' + have + '.');
    return say((v.must ? 'You have to pick, and ' + suit(s) + ' would be best: ' : 'I’d ' + (g.phase === 'second' ? 'call ' + suit(s) : g.dealer === 0 ? 'pick it up' : 'order it up') + '. You’d have ') + have + '.');
  }
  aim = h.id;
  if (g.phase === 'discard') {
    const s = R.suitOf(h.id), lone = g.hands[0].filter((id) => R.suitNow(id, g.trump) === s).length === 1 && R.suitNow(h.id, g.trump) !== g.trump;
    picked = h.id;
    return say('Put away ' + the(h.id) + (lone ? '. With no ' + suit(s) + ', you can trump them.' : ', your least useful card.') + ' Tap it again.');
  }
  say(why(g, v, h.id));
}
function why(g, v, id) {
  const t = g.trump, ok = R.choices(g), trump = R.suitNow(id, t) === t, play = 'Play ' + the(id);
  if (ok.length === 1) return cap(the(id)) + ' is the only card you can play.';
  if (!g.table.length) {
    const top = R.boss(id, t, v.gone.concat(v.away, v.took ? [] : [v.up]), g.hands[0]);
    if (trump) return 'Lead ' + the(id) + '. It ' + (R.team(g.maker) ? 'takes trumps away from them.' : 'pulls out their trumps.');
    return 'Lead ' + the(id) + (top ? '. It’s the highest ' + one(R.suitOf(id)) + ' left.' : ', and keep your better cards.');
  }
  const led = R.suitNow(g.table[0].id, t), b = g.table[R.best(g.table, t)], wins = R.power(id, t, led) > R.power(b.id, t, led), end = g.table.length === (g.alone ? 2 : 3);
  if (wins && b.seat === 2) return play + '. It makes the trick safer for the two of you.';
  if (wins) return play + (end ? '. It wins the trick.' : '. It beats what’s there so far.');
  if (b.seat === 2) return play + '. Biscuit is winning, so keep your better cards.';
  return play + (ok.some((x) => R.power(x, t, led) > R.power(b.id, t, led)) ? ', and keep your better cards.' : '. You can’t win this one, so throw a low card.');
}
$('hint').addEventListener('click', () => {
  if (hush) return;
  if (game.over) return start(game.level, game.goal, game.rules);
  if (mine()) return hint();
  if (game.phase === 'scored') return showEnd();
  if (game.phase === 'trick' || game.phase === 'thrown') return goOn();
  fast = true;
  fresh = false;
  peek = 0;
  if (next) next();
});

/* The end of a hand, the end of a game, and a new one */

function reason(g) {
  const m = g.maker, side = R.team(m), n = g.won[side], us = side === 0, pair = us ? 'you and Biscuit' : 'they';
  const who = verb(m, 'called ', 'called ') + suit(g.trump), other = TEAMS[1 - side];
  if (n < 3) return who + (g.alone ? ', played alone and' : ', but ' + pair) + ' won ' + (n === 1 ? 'only 1 trick' : n ? 'only ' + n + ' tricks' : 'no tricks at all') + '. It takes 3, so ' + other + ' get 2 points.';
  const take = n === 5 ? 'all 5 tricks' : n + ' of the 5 tricks';
  return who + (g.alone ? ', played alone and won ' + take : ', and ' + pair + ' won ' + take) + '. That’s ' + pts(g.gain[side]) + '.';
}
function showEnd() {
  const g = game;
  if (g.phase !== 'scored' || $('end').open) return;
  stop();
  const side = R.team(g.maker), won = g.gain[0] ? 0 : 1, euchred = g.won[side] < 3;
  text($('end-title'), g.over ? (won ? 'Salt and Pepper win this one' : 'You and Biscuit win!') : euchred ? (side ? 'You euchred them!' : 'You were euchred') : pts(g.gain[won]) + ' for ' + TEAMS[won]);
  text($('end-text'), reason(g));
  $('end-us').innerHTML = 'Us<small>' + g.before[0] + ' + ' + g.gain[0] + ' =</small><strong>' + g.score[0] + '</strong>';
  $('end-them').innerHTML = 'Them<small>' + g.before[1] + ' + ' + g.gain[1] + ' =</small><strong>' + g.score[1] + '</strong>';
  text($('end-next'), g.over ? 'Play again' : 'Next hand');
  text($('end-goal'), g.over ? '' : 'The first side to ' + g.goal + ' wins. ' + verb(R.next(g.dealer), 'deal', 'deals') + ' next.');
  $('end-other').hidden = !g.over;
  show('end');
}
$('end-next').addEventListener('click', () => { $('end').close(); if (game.over) start(game.level, game.goal, game.rules); else if (game.phase === 'scored') deal(); });
$('end-other').addEventListener('click', () => { $('end').close(); ask(); });
function start(level, goal, rules) {
  clear();
  fast = fresh = false;
  store(HOUSE, JSON.stringify({ goal, ...rules }));
  game = R.newGame(level, goal, rules, below);
  go(game.dealer ? NAMES[game.dealer] + ' deals first.' : 'You deal first.');
}
const boxes = { stick: $('stick'), alone: $('canada'), farmer: $('farmer') };
function ask() {
  document.querySelector('input[name=goal][value="' + game.goal + '"]').checked = true;
  for (const k of Object.keys(boxes)) boxes[k].checked = game.rules[k];
  $('clears').hidden = game.over;
  show('ask');
}
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
  b.closest('dialog').close();
  start(b.dataset.level, +document.querySelector('input[name=goal]:checked').value, Object.fromEntries(Object.entries(boxes).map(([k, el]) => [k, el.checked])));
}));
$('new').addEventListener('click', ask);
$('help-open').addEventListener('click', () => show('help'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* Dragging a card from your hand up onto the table. A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  const card = cards.find((c) => c.el.contains(e.target));
  if (card && mine() && (game.phase === 'play' || game.phase === 'discard') && game.hands[0].includes(card.id)) held = { id: card.id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y, el = cards[held.id].el;
  if (!dragged && Math.hypot(dx, dy) < 8) return;
  if (!dragged) { dragged = true; clear(); draw(); el.classList.add('held'); el.style.zIndex = 900; }
  el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { id, x, y } = held, el = cards[id].el;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  // The card slides on from where it was let go, not from where it was picked up.
  if (!cancelled) { el.style.left = parseFloat(el.style.left) + e.clientX - x + 'px'; el.style.top = parseFloat(el.style.top) + e.clientY - y + 'px'; }
  el.style.transform = '';
  void el.offsetWidth;
  const up = y - e.clientY > S.hh * 0.45 || (S.wide && x - e.clientX > S.hw * 2);
  if (cancelled || !up || !mine() || !game.hands[0].includes(id)) return draw();
  if (game.phase === 'discard') return act({ do: 'discard', id });
  if (!R.choices(game).includes(id)) return refuse(id);
  act({ do: 'play', id });
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

/* Settings, kept on this device */

const keepHow = () => { store(PLAY, JSON.stringify(how)); draw(); };
document.querySelectorAll('input[name=pace]').forEach((r) => {
  r.checked = r.value === how.pace;
  // A finished trick that was waiting for a tap, or not, goes by the new pace straight away.
  r.addEventListener('change', () => { how.pace = r.value; keepHow(); if (game.phase === 'trick' || game.phase === 'thrown') { if (PACE[how.pace][1]) later(goOn, PACE[how.pace][1]); else { stop(); say('Tap Go on when you’re ready.'); } } });
});
for (const k of ['marks', 'twice']) { $(k).checked = how[k]; $(k).addEventListener('change', () => { how[k] = $(k).checked; picked = null; keepHow(); }); }

// The words that are already in the page: the Help and New windows and the name of the score bar. The checkbox itself keeps the word it's about.
const fixed = [];
{
  const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = all.nextNode());) if (/trump/i.test(n.data) && !n.parentElement.closest('script, style, #triumph-label')) { const node = n, was = n.data; fixed.push(() => { node.data = word(was); }); }
  document.querySelectorAll('[aria-label*=trump]').forEach((el) => { const was = el.getAttribute('aria-label'); fixed.push(() => el.setAttribute('aria-label', word(was))); });
}
const reword = () => { document.body.classList.toggle('triumph', how.triumph); fixed.forEach((f) => f()); };
$('triumph').checked = how.triumph;
$('triumph').addEventListener('change', () => { how.triumph = $('triumph').checked; reword(); keepHow(); });
reword();

function resume() {
  const was = R.unpack(load(SAVE));
  if (!was) {
    const h = read(HOUSE, { goal: 10, ...R.NONE }), { goal, ...rules } = h;
    if (load(HOUSE)) return start('easy', R.GOALS.includes(goal) ? goal : 10, rules);
    // The very first game: a word on who's who.
    clear();
    game = R.newGame('easy', 10, {}, below);
    save();
    stop();
    if (mine()) return say('Biscuit is your partner. ' + prompt());
    say('Hello! Biscuit, across from you, is your partner. The first side to 10 wins.');
    return later(computer, 3500);
  }
  game = was;
  if (game.over) { say('This game is finished.'); return showEnd(); }
  if (game.phase === 'scored') { say('Here’s your game.'); return showEnd(); }
  go('Here’s your game.');
}
measure();
resume();
let was = '';
const refit = () => { const now = board.clientWidth + 'x' + board.clientHeight; if (now === was) return; was = now; measure(); draw(); };
if (window.ResizeObserver) new ResizeObserver(refit).observe(board); else addEventListener('resize', refit);
})();
