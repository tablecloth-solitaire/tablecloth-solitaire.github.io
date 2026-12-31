// Draws the game and handles taps, drags and the buttons. The rules and the computer player are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-spite.game.v1', MARKS = 'tablecloth-spite.marks', SIZE = 'tablecloth-spite.size';
const FACE = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const $ = (id) => document.getElementById(id);
// Opening a window puts the keyboard on one of its buttons, which can scroll a tall window down past its own title.
function show(id) { $(id).showModal(); $(id).scrollTop = 0; }
const pip = (s) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + SUITS[s] + '"></use></svg>';
const board = $('board'), last = R.last;
const a = (rank) => ([0, 7].includes(rank) ? 'an ' : 'a ') + R.nameOf(rank);
const the = (id) => 'the ' + R.nameOf(R.rankOf(id));
const cards_ = (n) => n + (n === 1 ? ' card' : ' cards');

let game, msg = '', picked = null, aim = null, past = [], sweep = null, moving = null, timer = 0, next = null, fast = false, tally = null, hush = 0;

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
const mine = () => game.turn === 0 && !game.over && game.begun;

/* The cards. There is one element for each, and they stay in the page, so a card can slide from place to place. */

const cards = Array.from({ length: R.DECK }, (_, id) => {
  const s = R.suitOf(id), rank = R.rankOf(id), el = document.createElement('div');
  el.innerHTML = '<button type="button"><span class="strip"><b></b>' + pip(s) + '</span><span class="big"></span>' + (rank === R.KING ? '<span class="wild"></span>' : '<span class="pip">' + pip(s) + '</span>') + '</button><div class="back"></div>';
  const button = el.firstChild;
  button.addEventListener('click', () => { if (!dragged) tap(id); });
  $('cards').append(el);
  return { id, el, button, strip: el.querySelector('b'), big: el.querySelector('.big'), wild: el.querySelector('.wild'), base: 'card ' + SUITS[s] + (s % 2 ? ' red' : '') + (rank === R.KING ? ' king' : '') };
});
const text = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
// The empty places: four middle stacks and four side stacks for each side.
const holes = {};
for (const [row, name] of [['mid', 'Middle stack'], ['me', 'Your side stack'], ['it', 'The computer’s side stack']]) {
  holes[row] = [0, 1, 2, 3].map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hole ' + row;
    b.dataset.name = name + ' ' + (i + 1);
    if (row === 'mid') b.textContent = 'A';
    b.addEventListener('click', () => { if (!dragged) (row === 'mid' ? tapMiddle(i) : row === 'me' ? tapSide(i) : say('The computer has nothing there.')); });
    $('holes').append(b);
    return b;
  });
}
const needs = [0, 1, 2, 3].map(() => { const p = document.createElement('p'); p.className = 'need'; $('holes').append(p); return p; });

// Works out every size from the room there is. Everything stands in five columns: a pile or the deck, then four stacks. The hand is five cards too.
// On a wide, short screen your cards go beside the middle instead of under it.
let S = null;
const TALL = 1.36, SHORT = 1.18, STRIP = 24, SMALL = 0.7;
function measure() {
  const W = board.clientWidth, H = board.clientHeight;
  const NAME = 28, NEED = 28, LIFT = 14, GAP = 10, EDGE = 5, LEAST = 2 * STRIP + 4;
  const fit = (wide) => {
    const room = wide ? (W - 32) / 2 : W, gap = Math.max(6, Math.min(14, room * 0.018)), across = (room - 2 * EDGE - 4 * gap) / 5;
    // On a short screen the cards get a little squatter, so they can stay wide.
    const rows = wide ? Math.min((H - NAME - GAP - NEED - 4) / (1 + SMALL), (H - LEAST - LIFT - 2 * EDGE) / 2) : (H - NAME - GAP - NEED - GAP - LEAST - LIFT - 2 * EDGE) / (3 + SMALL);
    const w = Math.floor(Math.max(36, Math.min(across, rows / SHORT, 128)));
    return { wide, room, gap, w, h: Math.floor(Math.min(w * TALL, Math.max(rows, w * SHORT))) };
  };
  let f = fit(false);
  if (W > H * 1.15) { const g = fit(true); if (g.w > f.w) f = g; }
  const { wide, room, gap, w, h } = f, sw = Math.round(w * SMALL), sh = Math.round(h * SMALL);
  const span = 5 * w + 4 * gap, left = Math.round((room - span) / 2), right = wide ? Math.round(W - room + (room - span) / 2) : left;
  const it = NAME;
  let mid, me, hand, most;
  if (wide) {
    const spare = Math.max(0, H - (NAME + sh + GAP + h + NEED + 4));
    mid = it + sh + GAP + Math.min(60, Math.round(spare * 0.5));
    const over = Math.max(0, H - 2 * h - LEAST - LIFT - 2 * EDGE), fan = LEAST + Math.min(over, 5 * STRIP);
    me = EDGE + fan;
    hand = Math.min(H - EDGE - h, me + h + LIFT + 24);
    most = Math.floor((fan - 4) / STRIP);
  } else {
    let spare = Math.max(0, H - (NAME + sh + GAP + h + NEED + GAP + LEAST + h + LIFT + h + 2 * EDGE));
    const extra = Math.min(3, Math.floor(spare / STRIP)) * STRIP;
    spare = Math.min(90, spare - extra);
    mid = it + sh + GAP + Math.round(spare * 0.35);
    me = mid + h + NEED + GAP + LEAST + extra + Math.round(spare * 0.3);
    hand = me + h + LIFT + Math.round(spare * 0.35);
    most = Math.floor((LEAST + extra - 4) / STRIP);
  }
  S = { wide, w, h, sw, sh, gap, left, right, it, mid, me, hand, most, NEED, col: (x0, i) => x0 + i * (w + gap) };
  board.style.setProperty('--w', w + 'px');
  const at = (el, x, y, width, height) => { el.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + width + 'px;height:' + height + 'px;--cw:' + width + 'px'; };
  for (let i = 0; i < 4; i++) {
    at(holes.mid[i], S.col(left, i + 1), mid, w, h);
    at(holes.me[i], S.col(right, i + 1), me, w, h);
    at(holes.it[i], S.col(left, i + 1) + (w - sw) / 2, it, sw, sh);
    at(needs[i], S.col(left, i + 1) - 2, mid + h + 3, w + 4, NEED - 3);
  }
  at($('deckhole'), left, mid, w, h);
  at($('needs'), left - 4, mid + h + 3, w + 8, NEED - 3);
  at($('mat0'), right - 5, me - 5, w + 10, h + 10);
  at($('mat1'), left + (w - sw) / 2 - 5, it - 1, sw + 10, sh + 6);
  $('you').style.cssText = 'left:' + (right - 5) + 'px;top:' + (me - 5 - 46) + 'px;width:' + (w + 10) + 'px';
  $('them').style.cssText = 'left:' + left + 'px;top:0;width:' + span + 'px';
}

// Your cards keep their places while you play from your hand, so nothing moves under your finger. New cards are sorted in.
let slots = new Map();
function seat() {
  const hand = game.hands[0], known = hand.every((id) => slots.has(id));
  if (known) return;
  slots = new Map(hand.slice().sort((x, y) => R.rankOf(x) - R.rankOf(y) || x - y).map((id, i) => [id, i + (hand.length < 4 ? 1 : 0)]));
}

function place(id, x, y, z, k = {}) {
  const c = cards[id], w = k.small ? S.sw : S.w;
  c.el.className = c.base + (k.down ? ' down' : '') + (k.under ? ' under' : '') + (k.can ? ' can' : '') + (id === picked ? ' picked' : '') + (k.glow ? ' glow' : '') + (k.as !== undefined && R.isWild(id) ? ' stands' : '');
  c.el.style.cssText = 'left:' + x + 'px;top:' + (id === picked ? y - 10 : y) + 'px;z-index:' + (id === moving ? 400 + z : z) + ';--cw:' + w + 'px;--ch:' + (k.small ? S.sh : S.h) + 'px';
  const face = FACE[k.as !== undefined ? k.as : R.rankOf(id)];
  text(c.big, face);
  text(c.strip, k.more ? '+' + k.more : face);
  text(c.wild, k.as !== undefined ? 'King' : 'Wild');
  c.el.classList.toggle('more', !!k.more);
  c.button.disabled = !k.live;
  c.button.setAttribute('aria-hidden', String(!k.live)); // cards nobody can use aren't read out
  c.button.tabIndex = k.live && !k.under ? 0 : -1;
  c.button.setAttribute('aria-label', k.label || '');
  if (k.hand) c.button.setAttribute('aria-pressed', String(id === picked)); else c.button.removeAttribute('aria-pressed');
}
function draw() {
  const g = game, on = mine(), up = marks.checked && on;
  seat();
  g.done.forEach((id, i) => place(id, S.left, S.mid, i + 1, { down: true }));
  g.deck.forEach((id, i) => place(id, S.left, S.mid, 60 + i, { down: true }));
  // The computer's side
  const small = (S.w - S.sw) / 2, itLeft = g.piles[1].length;
  g.piles[1].forEach((id, i) => place(id, S.left + small, S.it, i + 1, { small: true, down: i < itLeft - 1, live: i === itLeft - 1, label: 'The computer’s pile shows ' + a(R.rankOf(id)) }));
  g.sides[1].forEach((s, j) => s.forEach((id, i) => place(id, S.col(S.left, j + 1) + small, S.it, i + 1, { small: true, live: i === s.length - 1, label: 'The computer’s side stack ' + (j + 1) + ', ' + R.nameOf(R.rankOf(id)) })));
  const span = S.w * 5 + S.gap * 4, mini = 17;
  g.hands[1].forEach((id, i) => { place(id, S.left + span - mini - (g.hands[1].length - 1 - i) * 11, 2, i + 1, { down: true }); cards[id].el.style.setProperty('--cw', mini + 'px'); cards[id].el.style.setProperty('--ch', '23px'); });
  // The middle
  const spots = picked === null ? [] : R.spots(g, picked);
  g.mid.forEach((m, j) => {
    const gone = sweep && sweep.stack === j && !m.length ? sweep.cards : null, list = gone || m, x = S.col(S.left, j + 1), hot = aim ? aim.stack === j : spots.includes(j);
    list.forEach((id, i) => place(id, x, S.mid, i + 1, { as: i, live: i === list.length - 1 && !gone, glow: hot && i === list.length - 1 && !gone, label: 'Middle stack ' + (j + 1) + ', needs ' + a(m.length) }));
    holes.mid[j].classList.toggle('glow', !!hot && !m.length);
    holes.mid[j].setAttribute('aria-label', holes.mid[j].dataset.name + ', empty, needs an ace');
    text(needs[j], gone ? 'Done!' : FACE[m.length]);
    needs[j].classList.toggle('hot', !!hot);
  });
  // Your side
  const put = picked !== null && g.hands[0].includes(picked), n = g.piles[0].length;
  g.piles[0].forEach((id, i) => place(id, S.right, S.me, i + 1, { down: i < n - 1, live: i === n - 1, can: up && i === n - 1 && R.canPlay(g, id), label: 'Your pile shows ' + a(R.rankOf(id)) + ', ' + n + ' left' + (on && i === n - 1 && R.canPlay(g, id) ? '. It can be played.' : '') }));
  g.sides[0].forEach((s, j) => {
    const hot = aim ? aim.side === j : put && !spots.length, hidden = Math.max(0, s.length - 1 - S.most);
    s.forEach((id, i) => {
      const top = i === s.length - 1, back = s.length - 1 - i, over = hidden && i <= hidden;
      place(id, S.col(S.right, j + 1), S.me - Math.min(back, S.most) * STRIP, i + 1, { live: true, under: !top, more: over && !top ? hidden + 1 : 0, can: top && up && R.canPlay(g, id), glow: top && hot, label: 'Your side stack ' + (j + 1) + ', ' + R.nameOf(R.rankOf(id)) + (top && on && R.canPlay(g, id) ? '. It can be played.' : '') });
    });
    holes.me[j].classList.toggle('glow', !!hot && !s.length);
    holes.me[j].setAttribute('aria-label', holes.me[j].dataset.name + ', empty');
    holes.it[j].setAttribute('aria-label', holes.it[j].dataset.name + ', empty');
  });
  // An empty place that's covered can't be reached with the keyboard, and isn't read out.
  for (const [row, stacks] of [['mid', g.mid], ['me', g.sides[0]], ['it', g.sides[1]]]) holes[row].forEach((b, i) => { b.tabIndex = stacks[i].length ? -1 : 0; b.setAttribute('aria-hidden', String(!!stacks[i].length)); });
  g.hands[0].forEach((id, i) => place(id, S.col(S.right, slots.get(id)), S.hand, 20 + i, { hand: true, live: true, can: up && R.canPlay(g, id), label: 'Your ' + R.nameOf(R.rankOf(id)) + (on && R.canPlay(g, id) ? ', can be played' : '') }));

  $('you').innerHTML = 'You<strong>' + n + ' left</strong>';
  $('them').innerHTML = 'Computer <strong>' + itLeft + ' left</strong>';
  $('level').textContent = LEVELS[g.level];
  const skip = !g.over && g.turn === 1 && !past.length;
  $('undo').disabled = !past.length;
  // A tap meant for Skip ahead can land just as the button turns into something else, so the new one waits a moment.
  if ($('hint').textContent === 'Skip ahead' && !skip) { clearTimeout(hush); hush = setTimeout(() => { hush = 0; }, 700); }
  $('hint').textContent = g.over ? 'Play again' : skip ? 'Skip ahead' : 'Hint';
  $('hint').disabled = g.over ? false : skip ? fast : !mine();
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(words) { msg = words; draw(); }
function clear() { picked = null; aim = null; }
function stop() { clearTimeout(timer); timer = 0; next = null; }
function later(f, ms) { stop(); next = () => { stop(); f(); }; timer = setTimeout(next, fast ? 0 : ms); }

/* Your turn */

// What to say about the card now on top of your pile.
function nowShows() {
  const id = last(game.piles[0]), n = game.piles[0].length;
  return (n === 1 ? 'The last one is ' : 'Next up is ') + a(R.rankOf(id)) + (R.canPlay(game, id) ? ', and it can go too!' : '.');
}
let sweeper = 0;
function move(id, stack) {
  const from = R.find(game, id).from, was = game, before = game.mid[stack];
  clear();
  clearTimeout(sweeper);
  sweep = null;
  moving = id;
  game = R.play(game, id, stack);
  const finished = !game.mid[stack].length;
  if (finished) { sweep = { stack, cards: before.concat(id) }; sweeper = setTimeout(() => { sweep = null; draw(); }, 1100); }
  // A card off the pile turns over one nobody has seen, so that can't be taken back.
  past = game.turn === 1 || from === 'pile' ? [] : past.concat(was);
  return { from, finished };
}
function playMine(id, stack) {
  const { from, finished } = move(id, stack), done = finished ? ' That stack is finished.' : '';
  if (game.over) { save(); say('That’s the last card off your pile!'); return later(showEnd, 1300); }
  const refill = R.mustDraw(game);
  if (refill) { game = R.draw(game, below); past = []; }
  save();
  if (from === 'pile') return say('Off your pile! ' + nowShows() + done);
  if (game.fresh) return say(freshText());
  if (refill) return say('That used your whole hand, so here are five more.' + done);
  const top = last(game.piles[0]);
  if (R.canPlay(game, top)) return say('Now ' + the(top) + ' on your pile can go!' + done);
  say('You played ' + the(id) + '.' + (done || (anyPlay() ? '' : ' To end your turn, put a card on a side stack.')));
}
const freshText = () => 'The deck ran out. All the cards were shuffled and dealt again.';
const anyPlay = () => [last(game.piles[0]), ...game.hands[0], ...game.sides[0].filter((s) => s.length).map(last)].some((id) => R.canPlay(game, id));
function putMine(id, side) {
  const was = game;
  clear();
  moving = id;
  game = R.putDown(game, id, side);
  past = past.concat(was);
  save();
  say('You put down ' + the(id) + '. Undo takes it back.');
  // The turn can still be taken back until the computer picks up its cards.
  later(() => { past = []; tally = { pile: 0, played: 0 }; computer(); }, 1700);
  draw();
}
function tap(id) {
  if (game.over) return;
  const m = game.mid.findIndex((s) => s.includes(id));
  if (m >= 0) return tapMiddle(m);
  if (last(game.piles[1]) === id) return say('The computer’s pile shows ' + a(R.rankOf(id)) + '. It has ' + game.piles[1].length + ' to go.');
  const theirs = game.sides[1].findIndex((s) => s.includes(id));
  if (theirs >= 0) return say(under(game.sides[1][theirs], 'That’s the computer’s '));
  if (!mine()) return;
  const side = game.sides[0].findIndex((s) => s.includes(id));
  if (side >= 0) return tapSide(side);
  if (last(game.piles[0]) === id) return tapSource(id, 'Your pile shows ' + a(R.rankOf(id)));
  if (!game.hands[0].includes(id)) return;
  aim = null;
  if (picked === id) { picked = null; return say('Tap a card to play.'); }
  picked = id;
  const spots = R.spots(game, id);
  say(R.isWild(id) ? 'A king can be any card. Tap a middle stack, and it’s whatever that stack needs.'
    : spots.length ? 'Tap the glowing stack to play ' + the(id) + ', or a side stack to end your turn.'
    : 'No stack needs ' + a(R.rankOf(id)) + ' yet. Tap a side stack to put it there and end your turn.');
}
const under = (s, start) => start + R.nameOf(R.rankOf(last(s))) + (s.length > 1 ? '. Under it: ' + s.slice(0, -1).reverse().slice(0, 5).map((id) => R.nameOf(R.rankOf(id))).join(', ') + (s.length > 6 ? ' and more' : '') + '.' : '.');
// Your pile's card and the top of a side stack have only one use, so a tap plays them. A king could go on any stack, so it waits for you to choose.
function tapSource(id, what) {
  const spots = R.spots(game, id);
  if (R.isWild(id) && picked !== id) { clear(); picked = id; return say('This king can be any card. Tap the middle stack to put it on.'); }
  if (R.isWild(id)) { clear(); return say('Tap a card to play.'); }
  if (spots.length) return playMine(id, spots[0]);
  clear();
  say(what + '. No stack needs ' + a(R.rankOf(id)) + ' yet.');
}
function tapSide(j) {
  if (!mine()) return;
  if (picked !== null && game.hands[0].includes(picked)) return putMine(picked, j);
  const s = game.sides[0][j];
  if (!s.length) return say('This spot is free. To end your turn, tap a card in your hand, then tap here.');
  tapSource(last(s), 'This is ' + a(R.rankOf(last(s))));
}
function tapMiddle(j) {
  if (game.over || !mine()) return;
  const need = game.mid[j].length;
  if (picked === null) return say('This stack needs ' + a(need) + (need === 11 ? '. That finishes it.' : ' next.'));
  if (R.fits(R.rankOf(picked), need)) return playMine(picked, j);
  say('This stack needs ' + a(need) + ', not ' + a(R.rankOf(picked)) + '.');
}
$('undo').addEventListener('click', () => {
  if (!past.length) return;
  stop();
  clearTimeout(sweeper);
  sweep = null;
  clear();
  game = past[past.length - 1];
  past = past.slice(0, -1);
  moving = null;
  save();
  say('Taken back. It’s your turn.');
});

/* Hints come from the hard player, looking only at what you can see. */

function hint() {
  clear();
  const c = R.choose(R.seen(game), 'hard', () => 0.5), id = R.cardFor(game, c), top = last(game.piles[0]), goal = 'your pile’s ' + R.nameOf(R.rankOf(top));
  picked = id;
  if (!c.play) {
    aim = { side: c.at };
    const s = game.sides[0][c.at], on = !s.length ? 'in the empty spot' : R.rankOf(last(s)) === c.rank ? 'on the other ' + R.nameOf(c.rank) : 'on ' + the(last(s));
    return say((c.why === 'hold' ? 'I’d stop, to keep the computer’s ' + R.nameOf(R.rankOf(last(game.piles[1]))) + ' stuck. ' : 'I’d end your turn here. ') + 'Put ' + the(id) + ' ' + on + '.');
  }
  aim = { stack: c.stack };
  const stands = R.isWild(id) ? ' as ' + a(game.mid[c.stack].length) : '';
  if (c.from === 'pile') return say('Play ' + the(id) + ' from your pile' + stands + '. Tap the glowing stack.');
  const what = 'Play ' + (c.from === 'side' ? 'your side stack’s ' + R.nameOf(c.rank) : the(id)) + stands + '. ';
  if (c.why === 'pile') return say(what + 'That leads to ' + goal + '.');
  if (c.why === 'empty') return say(what + 'Your whole hand can go, for five new cards.');
  if (c.why === 'nearer') return say(what + 'That gets closer to ' + goal + '.');
  say(what + (c.from === 'side' ? 'It uncovers what’s beneath.' : 'You’ll draw a new card in its place.'));
}
$('hint').addEventListener('click', () => {
  if (hush) return;
  if (game.over) return start(game.level, game.size);
  if (game.turn === 1 && !past.length) { fast = true; if (next) next(); return; }
  if (mine()) hint();
});

/* The computer's turn, one step at a time, slow enough to follow. It chooses from R.seen(game), which holds nothing it shouldn't know. */

function computer() {
  if (game.over || game.turn !== 1) return;
  if (!tally) tally = { pile: 0, played: 0 };
  moving = null;
  if (R.mustDraw(game)) {
    const again = game.begun;
    game = R.draw(game, below);
    save();
    say(game.fresh ? freshText() : again ? 'The computer used its whole hand, so it gets five more cards.' : game.drew ? 'The computer picks up ' + cards_(game.drew) + '.' : 'The computer is thinking.');
    return later(computer, game.fresh ? 3000 : 900);
  }
  const c = R.choose(R.seen(game), game.level, chance), id = R.cardFor(game, c);
  if (c.play) {
    const as = game.mid[c.stack].length;
    move(id, c.stack);
    tally.played++;
    if (c.from === 'pile') tally.pile++;
    save();
    if (game.over) { say('The computer played the last card off its pile.'); fast = false; return later(showEnd, 1500); }
    say('The computer plays ' + a(R.rankOf(id)) + (R.isWild(id) ? ' as ' + a(as) : '') + (c.from === 'pile' ? ' off its pile. ' + game.piles[1].length + ' to go.' : c.from === 'side' ? ' from its side stack.' : '.'));
    return later(computer, 1150);
  }
  moving = id;
  game = R.putDown(game, id, c.at);
  const did = tally;
  tally = null;
  fast = false;
  begin('The computer ' + (did.pile ? 'got ' + cards_(did.pile) + ' off its pile, then put down ' + a(R.rankOf(id)) : did.played ? 'played ' + cards_(did.played) + ', but none off its pile' : 'couldn’t play, so it put down ' + a(R.rankOf(id))) + '. ');
}
// The start of your turn: your hand fills up by itself.
function begin(before) {
  game = R.draw(game, below);
  past = [];
  clear();
  save();
  say(game.fresh ? freshText() + ' Your turn.' : before + 'Your turn.');
}

/* The end, and a new game */

function showEnd() {
  if (!game.over || $('end').open) return;
  const won = R.winner(game) === 0, left = game.piles[won ? 1 : 0].length;
  $('end-title').textContent = won ? 'You won!' : 'The computer won this time';
  $('end-text').textContent = won ? 'Your pile is empty, and the computer still had ' + cards_(left) + ' to go.' : left === 1 ? 'You had just one card to go. So close!' : 'You had ' + left + ' cards to go.';
  $('end-again').innerHTML = 'Play again<small>' + LEVELS[game.level] + ', ' + game.size + ' cards each</small>';
  show('end');
}
function start(level, size) {
  stop();
  clearTimeout(sweeper);
  clear();
  sweep = tally = moving = null;
  fast = false;
  past = [];
  slots = new Map();
  store(SIZE, String(size));
  game = R.newGame(level, size, below);
  const mineTop = a(R.rankOf(last(game.piles[0]))), theirs = a(R.rankOf(last(game.piles[1])));
  if (game.turn === 0) return begin('Your pile shows ' + mineTop + ', and that beats ' + theirs + ', so you go first. ');
  save();
  say('The computer’s pile shows ' + theirs + ', and that beats ' + mineTop + ', so it goes first.');
  later(computer, 2200);
}
const sizeNow = () => { const r = document.querySelector('input[name=size]:checked'); return r ? +r.value : 15; };
function ask() {
  const r = document.querySelector('input[name=size][value="' + game.size + '"]');
  if (r) r.checked = true;
  $('clears').hidden = game.over;
  show('ask');
}
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); start(b.dataset.level, sizeNow()); }));
$('new').addEventListener('click', ask);
$('help-open').addEventListener('click', () => show('help'));
$('end-again').addEventListener('click', () => { $('end').close(); start(game.level, game.size); });
$('end-other').addEventListener('click', () => { $('end').close(); ask(); });
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* Dragging: from your hand, your pile or the top of a side stack onto a middle stack, or from your hand onto a side stack.
   A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  if (!mine()) return;
  const card = cards.find((c) => c.el.contains(e.target));
  if (card && R.find(game, card.id)) held = { id: card.id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!dragged && Math.hypot(dx, dy) < 8) return;
  const el = cards[held.id].el;
  if (!dragged) { dragged = true; aim = null; picked = held.id; draw(); el.classList.add('held'); el.style.zIndex = 900; }
  el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
// The middle or side stack nearest to where the card was let go, or null.
function target(x, y) {
  const near = (x0, y0, y1) => { if (y < y0 || y > y1) return -1; const i = Math.round((x - x0 - S.w / 2) / (S.w + S.gap)) - 1; return i >= 0 && i < 4 && Math.abs(x - (S.col(x0, i + 1) + S.w / 2)) <= (S.w + S.gap) / 2 + 2 ? i : -1; };
  const m = near(S.left, S.mid - 24, S.mid + S.h + S.NEED), s = near(S.right, S.me - S.most * STRIP, S.me + S.h + 6);
  return m >= 0 ? { stack: m } : s >= 0 ? { side: s } : null;
}
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const from = held, id = held.id;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  clear();
  // The card slides on from where it was let go, not from where it was picked up.
  const el = cards[id].el;
  if (!cancelled) {
    el.style.left = parseFloat(el.style.left) + e.clientX - from.x + 'px';
    el.style.top = parseFloat(el.style.top) + e.clientY - from.y + 'px';
  }
  el.style.transform = '';
  void el.offsetWidth;
  if (cancelled || !mine() || !R.find(game, id)) return draw();
  const box = board.getBoundingClientRect(), to = target(e.clientX - box.left, e.clientY - box.top), rank = R.rankOf(id);
  if (!to) return draw();
  if (to.stack !== undefined) {
    if (R.fits(rank, game.mid[to.stack].length)) return playMine(id, to.stack);
    return say('That stack needs ' + a(game.mid[to.stack].length) + ', not ' + a(rank) + '.');
  }
  if (game.hands[0].includes(id)) return putMine(id, to.side);
  if (last(game.sides[0][to.side]) === id) return draw();
  say('Only cards from your hand can go on a side stack.');
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

const marks = $('marks');
marks.checked = load(MARKS) !== 'no';
marks.addEventListener('change', () => { store(MARKS, marks.checked ? 'yes' : 'no'); draw(); });

function resume() {
  let was = null;
  try { was = JSON.parse(load(SAVE)); } catch (e) { /* unreadable save: deal a new game */ }
  const size = +load(SIZE);
  if (!R.isWhole(was)) {
    start('easy', R.SIZES.includes(size) ? size : 10);
    if (size) return;
    // The very first game: you go first, with a word on what it's about.
    while (game.turn) start('easy', 10);
    return say('Empty your pile first to win. ' + (anyPlay() ? 'Tap a card with a yellow edge to play it.' : 'Nothing fits yet, so put a card on a side stack.'));
  }
  game = was;
  if (game.over) { say('This game is finished.'); return showEnd(); }
  if (game.turn === 1) { say('Here’s your game. It’s the computer’s turn.'); return later(computer, 1500); }
  if (R.mustDraw(game)) return begin('Here’s your game. ');
  say('Here’s your game. It’s your turn.');
}
measure();
resume();
let was = '';
const refit = () => { const now = board.clientWidth + 'x' + board.clientHeight; if (now === was) return; was = now; measure(); draw(); };
if (window.ResizeObserver) new ResizeObserver(refit).observe(board); else addEventListener('resize', refit);
})();
