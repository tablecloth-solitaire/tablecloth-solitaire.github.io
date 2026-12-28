// Draws the game and handles taps, drags, keys and the buttons. The rules are in rules.js.
(() => {
const R = Rules;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-word-tiles.game.v1';
const NAMES = 'tablecloth-word-tiles.names';
const $ = (id) => document.getElementById(id);
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
R.unpack(WORDS);
// Words of 12 letters or more only fit the full tray, so they're fetched the first time someone plays on it.
let longToo = false;
function wordsFor(size, then) {
  if (size !== 'full' || longToo) return then();
  const got = () => { longToo = true; R.unpack(WORDS, LONG_WORDS); then(); };
  if (typeof LONG_WORDS === 'string') return got();
  const s = document.createElement('script');
  s.src = 'app/words-long.js';
  s.onload = got;
  s.onerror = () => { s.remove(); then(); }; // offline before they came: play without them
  document.head.append(s);
}

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
// Whose letters are showing: against the computer it's always yours.
const seat = () => (two() ? game.turn : 0);
const save = () => { game.hands[seat()] = slots.map((s) => s.c); store(SAVE, JSON.stringify(game)); };

// game: who ('easy', 'medium', 'hard' or 'two'), size ('regular', 'big' or 'full', the tray), names, board, hands, bowl, scores, turns, turn, last, dull, best, over
// slots: the hand being played. Each one is { c: letter, i: square or -1, as: the letter it stands for }.
let covered = false;
let game, slots, picked, cursor, down, lit, hinted, drop, msg, clock;
const two = () => game.who === 'two';
const myTurn = () => !game.over && (two() || game.turn === 0);
const laid = () => slots.filter((s) => s.i >= 0).map((s) => ({ i: s.i, c: s.as }));
const cap = (c) => (c === '?' ? '' : c.toLowerCase() === 'q' ? 'Qu' : c.toUpperCase());
const list = (words) => (words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]);
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const pts = (n) => count(n, 'point', 'points');

function begin(who, names, size) {
  clearTimeout(clock);
  R.setTray(size);
  const bowl = R.fullBowl();
  game = { who, size, names, board: Array(R.N * R.N).fill(''), hands: [R.fill([], bowl, random), R.fill([], bowl, random)], bowl, scores: [0, 0], turns: [0, 0], turn: 0, last: [], dull: 0, best: null, over: false };
  take(false);
  msg = 'Make a word that crosses the flower. Tap a square, then tap your letters.';
  if (two()) handOver('');
}
// Picks up the hand to show.
function take(keep) {
  slots = game.hands[seat()].map((c) => ({ c, i: -1, as: '' }));
  picked = -1; cursor = -1; down = false; lit = []; hinted = null; near = null; if (!keep) drop = false;
}
function resume() {
  try {
    const g = JSON.parse(load(SAVE));
    if (g && !g.size) g.size = 'regular'; // saved before there was a bigger tray
    if (g && Object.keys(R.TRAYS).includes(g.size)) R.setTray(g.size);
    const all = R.fullBowl().sort().join('');
    const text = (a) => Array.isArray(a) && a.every((c) => typeof c === 'string');
    const pair = (a) => Array.isArray(a) && a.length === 2 && a.every((n) => Number.isInteger(n) && n >= 0);
    if (g && Object.keys(R.TRAYS).includes(g.size) && (g.who === 'two' || R.PLAYERS[g.who]) && text(g.names) && g.names.length === 2 && text(g.board) && g.board.length === R.N * R.N && g.hands.length === 2 && g.hands.every(text) && text(g.bowl) && pair(g.scores) && pair(g.turns) && (g.turn === 0 || g.turn === 1) && Array.isArray(g.last)
      && (g.over || [...g.board.filter(Boolean).map((c) => (c < 'a' ? '?' : c)), ...g.hands.flat(), ...g.bowl].sort().join('') === all)) {
      if (g.over) return begin(g.who, g.names, g.size);
      game = g; take(false);
      msg = 'Here’s your game, where you left it.';
      if (two()) handOver(''); else if (game.turn === 1) computer();
      return;
    }
  } catch (e) { /* unreadable save: start a new game */ }
  begin('easy', ['You', R.PLAYERS.easy.name], 'regular');
}

// ---- Drawing ----
let cells = [];
function lay() { // sets out the squares for this game's tray
  if (cells.length === R.N * R.N) return;
  cells = R.MARKS.map((mark, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.addEventListener('click', () => tapSquare(i));
    return b;
  });
  $('board').replaceChildren(...cells);
  $('board').classList.toggle('big', R.N > 9);
  $('board').classList.toggle('full', R.N > 11);
  document.body.style.setProperty('--n', R.N);
  fit();
}
const FLOWER = '<svg viewBox="-12 -12 24 24" aria-hidden="true">' + [0, 72, 144, 216, 288].map((a) => '<circle cy="-6.4" r="4.7" fill="#FFE9B8" transform="rotate(' + a + ')"/>').join('') + '<circle r="3.6" fill="#FFD25E"/></svg>';
const ARROW = (turned) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h16M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"' + (turned ? ' transform="rotate(90 12 12)"' : '') + '/></svg>';
const KIND = { '+5': 'plus', '+10': 'ten', '2×': 'twice' };
const SAY = { '+5': '5 extra points', '+10': '10 extra points', '2×': 'doubles the word' };

function draw() {
  lay();
  move();
  const put = laid(), at = new Map(put.map((p) => [p.i, p.c]));
  cells.forEach((b, i) => {
    const mine = at.get(i), c = mine || game.board[i], mark = R.MARKS[i], here = i === cursor && !c;
    b.className = [!c && KIND[mark], here && 'here', lit.includes(i) && !c && 'lit'].filter(Boolean).join(' ');
    const k = game.last.indexOf(i);
    b.innerHTML = c ? '<span class="lump' + (c < 'a' ? ' blank' : '') + (cap(c) === 'Qu' ? ' qu' : '') + (mine ? ' laid' : k >= 0 ? ' new' : '') + (looked.includes(i) ? ' looked' : '') + (drop && k >= 0 ? ' drop" style="--k:' + k : '') + '">' + cap(c) + '</span>'
      : here ? ARROW(down) : mark ? '<span>' + mark + '</span>' : i === R.MIDDLE ? FLOWER : '';
    b.tabIndex = i === (cursor >= 0 ? cursor : R.MIDDLE) ? 0 : -1;
    b.setAttribute('aria-label', 'Row ' + (Math.floor(i / R.N) + 1) + ', column ' + (i % R.N + 1) + ': ' + (c ? cap(c) + (mine ? ', yours, not played yet' : '') : SAY[mark] || (i === R.MIDDLE ? 'the flower' : 'empty')) + (here ? ', your letters go here, ' + (down ? 'downward' : 'across') : ''));
  });
  drop = false;
  $('hand').replaceChildren(...slots.map((s, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = s.i >= 0 ? '' : 'lump' + (s.c === 'q' ? ' qu' : '') + ('mw'.includes(s.c) ? ' wide' : '') + (k === picked ? ' picked' : '') + (myTurn() ? '' : ' away');
    if (s.i < 0) b.innerHTML = '<i>' + cap(s.c) + '</i>' + (s.c === '?' ? '' : '<small>' + R.points(s.c) + '</small>');
    b.setAttribute('aria-label', s.i >= 0 ? 'Gap: ' + (cap(s.as) || 'blank') + ' is on the tray' : s.c === '?' ? 'Blank, can be any letter' : cap(s.c) + ', ' + pts(R.points(s.c)));
    b.addEventListener('click', () => tapHand(k));
    return b;
  }));
  for (const k of [0, 1]) {
    $('name' + k).textContent = game.names[k]; $('score' + k).textContent = game.scores[k];
    $('side' + k).classList.toggle('turn', !game.over && game.turn === k);
  }
  $('left').textContent = game.bowl.length ? game.bowl.length + ' left in the bowl' : 'The bowl is empty';
  const k = put.length ? R.check(game.board, put) : null;
  const on = myTurn();
  $('play').textContent = k && k.why === 'fine' ? 'Play for ' + k.total : 'Play';
  $('play').classList.toggle('ready', Boolean(on && k && k.why === 'fine'));
  $('shuffle').textContent = put.length ? 'Take back' : 'Shuffle';
  $('swap').textContent = game.bowl.length ? 'Swap' : 'Skip';
  for (const id of ['play', 'shuffle', 'swap', 'hint']) $(id).disabled = !on;
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(text) { msg = text; draw(); }
// What the letters on the tray come to so far.
function weigh() {
  const put = laid();
  if (!put.length) return say(cursor >= 0 ? 'Tap your letters. Tap the arrow to turn it.' : '');
  const k = R.check(game.board, put);
  if (k.why === 'fine') {
    const extra = R.extraFor(put.length);
    return say(list(k.words.map((w) => R.show(w.word))) + (k.words.length > 1 ? ' are' : ' is') + ' worth ' + k.total + (extra ? ', with ' + extra + ' extra for using ' + put.length + ' letters.' : '.'));
  }
  say(k.why === 'word' ? list(k.bad.map(R.show)) + (k.bad.length > 1 ? ' aren’t words yet.' : ' isn’t a word yet.') : WHY[k.why]);
}
const WHY = {
  nothing: 'Put some letters on the tray first.',
  line: 'Your letters need to sit in one straight line.',
  gap: 'There’s a gap. Fill it, or move a letter closer.',
  middle: 'The first word has to cross the flower in the middle.',
  short: 'You need at least two letters.',
  apart: 'New words have to touch one that’s already there.',
};

// ---- Putting letters down ----
const free = (i) => !game.board[i] && !slots.some((s) => s.i === i);
const beside = (i, d) => { const j = i + d; return j >= 0 && j < R.N * R.N && (Math.abs(d) > 1 || Math.floor(i / R.N) === Math.floor(j / R.N)) ? j : -1; };
const taken = (i) => i >= 0 && Boolean(game.board[i]);
function onward(i) { let j = i; do j = beside(j, down ? R.N : 1); while (j >= 0 && !free(j)); return j; }
function clearHint() { lit = []; hinted = null; }

function place(k, i, then) {
  const s = slots[k];
  const put = (as) => { s.i = i; s.as = as; picked = -1; cursor = then ? onward(i) : -1; clearHint(); closeTo(cursor >= 0 ? cursor : i); weigh(); };
  if (s.c === '?') askLetter(put); else put(s.c);
}
function giveBack(i) {
  const s = slots.find((x) => x.i === i);
  s.i = -1; s.as = '';
  if (cursor >= 0 || slots.every((x) => x.i < 0)) cursor = i;
  picked = -1; clearHint(); weigh();
}
function tapSquare(i) {
  if (game.board[i]) return look(wordsAt(i));
  if (!myTurn()) return;
  if (slots.some((s) => s.i === i)) return giveBack(i);
  if (picked >= 0) return place(picked, i, false);
  if (cursor === i) down = !down;
  else {
    cursor = i;
    const side = taken(beside(i, -1)) || taken(beside(i, 1)), above = taken(beside(i, -R.N)) || taken(beside(i, R.N));
    if (side !== above) down = above;
  }
  closeTo(i);
  weigh();
}
function tapHand(k) {
  if (!myTurn() || slots[k].i >= 0) return;
  if (cursor >= 0) return place(k, cursor, true);
  picked = picked === k ? -1 : k;
  if (picked < 0) weigh(); else say('Now tap a square for it.');
}
function takeBack() {
  slots.forEach((s) => { s.i = -1; s.as = ''; });
  picked = -1; cursor = -1; near = null; clearHint();
}
let answer = null;
function askLetter(done) { answer = done; $('which').showModal(); }
'abcdefghijklmnopqrstuvwxyz'.split('').forEach((c) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'lump'; b.textContent = cap(c);
  b.addEventListener('click', () => { $('which').close(); const done = answer; answer = null; if (done) done(c.toUpperCase()); });
  $('letters').append(b);
});

// ---- What a word means: tap it on the tray, or slide a finger across it ----
let looked = [];
const wordsAt = (i) => (game.board[i] ? [true, false].map((across) => R.wordThrough(game.board, i, across)).filter((w) => w.length > 1) : []);
function look(words) { // words: lists of squares
  if (!words.length || covered) return;
  looked = words.flat(); draw();
  const spelled = words.map((w) => R.spell(w, game.board));
  const tell = (loaded) => {
    $('meaning-words').replaceChildren(...spelled.flatMap((s) => {
      const word = s.replace(/q/g, 'qu'), m = loaded === true ? Meanings.find(word) : null, h = document.createElement('h2'), p = document.createElement('p');
      h.textContent = word.toUpperCase();
      p.textContent = m ? (m.from ? 'From ' + m.from.toUpperCase() + ': ' : '') + m.text + (/[.?!…”]$/.test(m.text) ? '' : '.')
        : loaded === null ? 'Looking it up.' : loaded ? 'It’s in our word list, so it counts, but we don’t have a meaning for it.' : 'The meanings haven’t downloaded yet. Try again when you’re online.';
      if (m && !m.from) p.textContent = p.textContent[0].toUpperCase() + p.textContent.slice(1);
      return [h, p];
    }));
  };
  tell(null);
  $('meaning').showModal();
  Meanings.ready().then(tell);
}
$('meaning').addEventListener('close', () => { looked = []; draw(); });
// The square under a point, or -1.
function under(x, y) {
  const box = $('board').getBoundingClientRect(), c = Math.floor((x - box.left) / box.width * R.N), r = Math.floor((y - box.top) / box.height * R.N);
  return r >= 0 && c >= 0 && r < R.N && c < R.N ? r * R.N + c : -1;
}
let slide = null; // a finger moving over the tray, not holding a letter. from: where it started. pan: where the tray was, when an empty square is pulled to look around
function slidWord(x, y) { // the played word that the slide has gone along
  const wide = Math.abs(x - slide.x) >= Math.abs(y - slide.y), a = slide.from, b = wide ? under(x, slide.y) : under(slide.x, y);
  if (b < 0) return slide.word;
  const d = wide ? 1 : R.N, passed = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b); i += d) if (game.board[i]) passed.push(i);
  const best = passed.map((i) => R.wordThrough(game.board, i, wide)).filter((w) => w.length > 1).sort((p, q) => q.filter((i) => passed.includes(i)).length - p.filter((i) => passed.includes(i)).length)[0];
  return best && best.filter((i) => passed.includes(i)).length > 1 ? best : null;
}
addEventListener('pointerdown', (e) => {
  if (slide || covered || e.button > 0 || document.querySelector('dialog[open]') || !e.target.closest || !e.target.closest('#board button')) return;
  const from = under(e.clientX, e.clientY);
  if (from >= 0 && !slots.some((s) => s.i === from)) slide = { id: e.pointerId, from, x: e.clientX, y: e.clientY, word: null, pan: near && !game.board[from] ? { ...near } : null, moved: false };
});
addEventListener('pointermove', (e) => {
  if (!slide || e.pointerId !== slide.id) return;
  if (slide.pan) {
    const dx = e.clientX - slide.x, dy = e.clientY - slide.y;
    if (!slide.moved && Math.hypot(dx, dy) < 9) return;
    slide.moved = true; $('window').classList.add('held');
    return frame(slide.pan.x - dx, slide.pan.y - dy);
  }
  slide.word = slidWord(e.clientX, e.clientY);
  cells.forEach((b, i) => { if (game.board[i]) b.firstChild.classList.toggle('looked', Boolean(slide.word && slide.word.includes(i))); });
});
function slid(e, cancelled) {
  if (!slide || e.pointerId !== slide.id) return;
  const { word, moved } = slide;
  slide = null;
  if (moved) { dragged = Date.now(); $('window').classList.remove('held'); }
  if (!word) return;
  dragged = Date.now();
  if (cancelled) draw(); else look([word]);
}
addEventListener('pointerup', (e) => slid(e, false));
addEventListener('pointercancel', (e) => slid(e, true));

// ---- On a phone the full tray's squares are small, so it comes closer where a word is being put ----
let cell = 40, near = null; // near: how far the zoomed tray is moved, or null when all of it shows
const CLOSE = 42; // how wide a square gets
const canZoom = () => R.N > 11 && cell < 34;
const inWindow = (x, y, spare) => { const w = $('window').getBoundingClientRect(); return x > w.left - spare && x < w.right + spare && y > w.top - spare && y < w.bottom + spare; };
function move() {
  if (!canZoom()) near = null;
  $('board').style.transform = near ? 'translate(' + -near.x + 'px,' + -near.y + 'px) scale(' + CLOSE / cell + ')' : '';
  $('window').classList.toggle('near', Boolean(near));
  $('zoom').textContent = near ? 'Show the whole tray' : 'Zoom in';
}
function frame(x, y) {
  const most = (CLOSE - cell) * R.N, keep = (v) => Math.max(0, Math.min(most, v));
  near = { x: keep(x), y: keep(y) };
  move();
}
function closeTo(i) {
  if (!canZoom()) return;
  const c = i % R.N + .5, r = Math.floor(i / R.N) + .5;
  // Coming closer, the square stays where it is, so it's still under the finger.
  if (!near) return frame(c * (CLOSE - cell), r * (CLOSE - cell));
  // Already close: move only as far as it takes to show the square with some room around it.
  const shows = cell * R.N, fitIn = (at, from, ahead) => Math.max(at * CLOSE + (ahead ? 2.5 : 1.5) * CLOSE - shows, Math.min(at * CLOSE - 1.5 * CLOSE, from));
  frame(fitIn(c, near.x, !down), fitIn(r, near.y, down));
}
$('zoom').addEventListener('click', () => {
  if (near) near = null;
  else { const put = laid(); closeTo(cursor >= 0 ? cursor : put.length ? put[0].i : game.last.length ? game.last[0] : R.MIDDLE); }
  move();
});
// Tabbing to a square must not scroll the tray inside its frame.
$('window').addEventListener('scroll', () => { $('window').scrollLeft = 0; $('window').scrollTop = 0; });

// Dragging: from the hand or the tray, to a square, back to the hand, or along the hand to change the order.
let drag = null;
function spot(x, y) { // the empty square nearest to a point, if there's one close by
  const box = $('board').getBoundingClientRect(), size = box.width / R.N;
  if (near && !inWindow(x, y, size * .6)) return -1;
  let best = -1, least = size * 1.1;
  for (let i = 0; i < R.N * R.N; i++) {
    const dx = x - box.left - (i % R.N + .5) * size, dy = y - box.top - (Math.floor(i / R.N) + .5) * size, far = Math.hypot(dx, dy);
    if (far < least && (free(i) || i === slots[drag.k].i)) { least = far; best = i; }
  }
  return best;
}
addEventListener('pointerdown', (e) => {
  if (drag || !myTurn() || e.button > 0 || document.querySelector('dialog[open]') || !e.target.closest) return;
  const b = e.target.closest('#hand button, #board button');
  if (!b) return;
  const k = b.parentNode === $('hand') ? [...$('hand').children].indexOf(b) : slots.findIndex((s) => s.i === cells.indexOf(b));
  if (k < 0 || !slots[k] || (b.parentNode === $('hand') && slots[k].i >= 0)) return;
  drag = { k, id: e.pointerId, x: e.clientX, y: e.clientY, up: e.pointerType === 'mouse' ? 0 : 36, ghost: null };
});
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
    const s = slots[drag.k];
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'lump ghost'; drag.ghost.textContent = cap(s.as || s.c);
    document.body.append(drag.ghost);
  }
  drag.at = { x: e.clientX, y: e.clientY - drag.up };
  hover();
  // Held at the edge of a zoomed tray, a letter moves the tray along.
  if (near && !drag.clock) drag.clock = setInterval(() => {
    const w = $('window').getBoundingClientRect(), { x, y } = drag.at, by = (p, a, z) => (p < a + 24 ? -7 : p > z - 24 ? 7 : 0);
    if (!near || !inWindow(x, y, 12)) return;
    const dx = by(x, w.left, w.right), dy = by(y, w.top, w.bottom);
    if (dx || dy) { $('window').classList.add('held'); frame(near.x + dx, near.y + dy); hover(); }
  }, 30);
});
function hover() { // the letter under the finger, and the square it would land on
  const { x, y } = drag.at, wide = canZoom() && !near && inWindow(x, y, 20) ? cell * 1.35 : 58;
  Object.assign(drag.ghost.style, { width: wide + 'px', height: wide + 'px', fontSize: wide * .69 + 'px', transform: 'translate(' + (x - wide / 2) + 'px,' + (y - wide / 2) + 'px)' });
  const over = spot(x, y);
  cells.forEach((b, i) => b.classList.toggle('lit', i === over));
}
let dragged = 0;
function letGo(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  clearInterval(drag.clock); $('window').classList.remove('held');
  const { k, ghost, up } = drag, over = ghost && !cancelled ? spot(e.clientX, e.clientY - up) : -1;
  drag = null;
  if (!ghost) return;
  ghost.remove();
  dragged = Date.now();
  if (over >= 0) {
    const s = slots[k];
    if (s.i >= 0) { s.i = over; cursor = -1; clearHint(); closeTo(over); weigh(); } else place(k, over, false);
    return;
  }
  const box = $('hand').getBoundingClientRect();
  if (slots[k].i >= 0) giveBack(slots[k].i);
  else if (!cancelled && e.clientY > box.top - 20) {
    const to = Math.max(0, Math.min(slots.length - 1, Math.floor((e.clientX - box.left) / box.width * R.HAND)));
    slots.splice(to, 0, slots.splice(k, 1)[0]);
    picked = -1; draw(); save();
  } else draw();
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));
// The click that some browsers send at the end of a drag isn't a tap.
addEventListener('click', (e) => { if (Date.now() - dragged < 60) { e.stopPropagation(); e.preventDefault(); } }, true);

// ---- Turns ----
const CHEER = ['“My turn to be nervous.”', '“Oh, that’s a good one.”', '“I wanted that spot.”', '“You’ve done this before.”'];
const BOAST = ['“Couldn’t resist.”', '“That one tickled me.”', '“I’ve been saving that.”'];
const any = (a) => a[Math.floor(random() * a.length)];

function finish(put, k) { // whoever's turn it is plays these letters
  const t = game.turn;
  put.forEach((p) => { game.board[p.i] = p.c; });
  game.scores[t] += k.total; game.turns[t]++; game.dull = 0;
  game.last = put.map((p) => p.i).sort((a, b) => a - b);
  for (const w of k.words) if (!game.best || w.points > game.best.points) game.best = { word: w.word, points: w.points, by: t };
  game.hands[t] = R.fill(R.lettersLeft(game.hands[t], put), game.bowl, random);
}
const told = (k) => list(k.words.map((w) => R.show(w.word))) + ' for ' + k.total;
function play() {
  if (!myTurn()) return;
  const put = laid(), k = R.check(game.board, put);
  if (k.why === 'word') return say(list(k.bad.map(R.show)) + (k.bad.length > 1 ? ' aren’t' : ' isn’t') + ' in our word list. No harm done, so try another.');
  if (k.why !== 'fine') return say(WHY[k.why]);
  game.hands[game.turn] = slots.map((s) => s.c);
  finish(put, k);
  nextTurn((two() ? game.names[game.turn] : 'You') + ' played ' + told(k) + '.', k.total >= 22);
}
function pass(text) { game.dull++; game.turns[game.turn]++; game.last = []; nextTurn(text, false); }
function nextTurn(news, grand) {
  if ((!game.bowl.length && !game.hands[game.turn].length) || game.dull >= (game.bowl.length ? 4 : 2)) return end();
  game.turn = 1 - game.turn;
  // With the bowl empty and no word to be made, there's nothing to do but skip.
  if (!game.bowl.length && !R.canPlay(game.board, game.hands[game.turn])) {
    const who = game.names[game.turn];
    game.dull++;
    if (game.dull >= 2) return end();
    news += ' ' + (who === 'You' ? 'You have' : who + ' has') + ' no words left to make.';
    game.turn = 1 - game.turn;
    if (!R.canPlay(game.board, game.hands[game.turn])) return end();
  }
  take(true);
  msg = news;
  save();
  if (two()) { drop = true; draw(); handOver(news); }
  else if (game.turn === 1) { msg = news + (grand ? ' ' + any(CHEER) : ' ' + game.names[1] + ' is thinking.'); draw(); computer(); }
  else { draw(); tellIfStuck(); }
}
function computer() {
  const g = game;
  clearTimeout(clock);
  clock = setTimeout(() => {
    if (g !== game || game.over || game.turn !== 1) return;
    const put = R.choose(game.board, game.hands[1], game.who, game.turns[0] ? game.scores[0] / game.turns[0] : 11, random);
    const who = game.names[1];
    if (put) {
      const k = R.check(game.board, put);
      finish(put, k);
      drop = true;
      return nextTurn(who + ' played ' + told(k) + '.' + (k.total >= 20 ? ' ' + any(BOAST) : ''), false);
    }
    if (game.bowl.length) { trade(1, game.hands[1].map((c, i) => i)); return pass(who + ' couldn’t find a word and swapped letters.'); }
    pass(who + ' couldn’t find a word and skipped a turn.');
  }, calm ? 500 : 1300);
}
function trade(t, which) { // puts these letters back in the bowl after drawing new ones
  const out = which.slice(0, game.bowl.length).map((k) => game.hands[t][k]);
  const keep = game.hands[t].slice();
  for (const c of out) keep.splice(keep.indexOf(c), 1);
  const size = game.hands[t].length;
  const fresh = Array.from({ length: out.length }, () => R.takeOne(game.bowl, random));
  game.hands[t] = keep.concat(fresh).slice(0, size);
  game.bowl.push(...out);
  return out.length;
}
function tellIfStuck() {
  const g = game;
  setTimeout(() => { if (g === game && myTurn() && !laid().length && !R.canPlay(game.board, game.hands[game.turn])) say(msg + ' None of your letters fit, so swap some.'); }, 60);
}
function end() {
  game.over = true;
  take(true);
  const [a, b] = game.scores, tie = a === b, first = a > b;
  const winner = game.names[first ? 0 : 1];
  $('over-title').textContent = tie ? 'It’s a tie!' : winner === 'You' ? 'You won!' : winner + ' won!';
  const art = tie ? 'EVEN' : two() || first ? 'SWEET' : 'AGAIN';
  $('over-art').replaceChildren(...[...art].map((c) => { const s = document.createElement('span'); s.className = 'lump'; s.textContent = c; return s; }));
  for (const k of [0, 1]) { $('end-name' + k).textContent = game.names[k]; $('end-score' + k).textContent = game.scores[k]; $('end' + k).classList.toggle('top', !tie && first === (k === 0)); }
  $('over-best').textContent = game.best ? 'Best word: ' + R.show(game.best.word) + ', ' + game.best.points + ' points, by ' + (game.names[game.best.by] === 'You' ? 'you' : game.names[game.best.by]) + '.' : '';
  msg = 'That’s the end of the game.';
  drop = true; draw(); save();
  const g = game;
  setTimeout(() => { if (g === game) $('over').showModal(); }, calm ? 0 : 1100);
}

// Two people, one phone: the letters stay covered until the right person has it.
function handOver(news) {
  const who = game.names[game.turn];
  $('pass-title').textContent = who + '’s turn';
  $('pass-news').textContent = news;
  $('pass-news').hidden = !news;
  $('pass-text').textContent = 'Hand the phone to ' + who + '. The letters stay hidden until you tap.';
  $('pass-go').textContent = 'Show my letters';
  covered = true; $('hand').style.visibility = 'hidden';
  $('pass').showModal();
}
function uncover() {
  if (!covered) return;
  covered = false; $('hand').style.visibility = '';
  draw(); tellIfStuck();
}
$('pass').addEventListener('cancel', (e) => e.preventDefault());
$('pass').addEventListener('close', uncover);
$('pass-go').addEventListener('click', () => { $('pass').close(); uncover(); });

// ---- Buttons ----
$('play').addEventListener('click', play);
$('shuffle').addEventListener('click', () => {
  if (laid().length) { takeBack(); return say(''); }
  for (let k = slots.length - 1; k > 0; k--) { const j = Math.floor(random() * (k + 1)); [slots[k], slots[j]] = [slots[j], slots[k]]; }
  picked = -1; draw(); save();
});
$('hint').addEventListener('click', () => {
  if (hinted) {
    const put = hinted;
    takeBack();
    for (const p of put) { const s = slots.find((x) => x.i < 0 && x.c === (p.c < 'a' ? '?' : p.c)); s.i = p.i; s.as = p.c; }
    const k = R.check(game.board, put);
    return say('How about ' + list(k.words.map((w) => R.show(w.word))) + '? Tap Play if you like it.');
  }
  takeBack();
  const put = R.hint(game.board, slots.map((s) => s.c));
  if (!put) return say(game.bowl.length ? 'None of your letters fit. Tap Swap to get new ones.' : 'There’s no word left to make. Tap Skip.');
  hinted = put; lit = put.map((p) => p.i);
  const k = R.check(game.board, put);
  say('There’s a word for ' + pts(k.total) + ' using the lit-up ' + (put.length === 1 ? 'square' : 'squares') + '. Tap Hint again to see it.');
});
let out = [];
$('swap').addEventListener('click', () => {
  takeBack(); out = []; say('');
  const some = game.bowl.length;
  $('swap-title').textContent = some ? 'Swap letters' : 'Skip your turn?';
  $('swap-text').textContent = !some ? 'The bowl is empty, so there’s nothing to swap. The game ends once nobody can find a word.'
    : 'Tap the letters you don’t want. Swapping uses up your turn.' + (some < slots.length ? ' The bowl has only ' + some + ' left.' : '');
  $('swap-pick').replaceChildren(...(some ? slots : []).map((s, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lump'; b.textContent = cap(s.c); b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', cap(s.c) || 'Blank');
    b.addEventListener('click', () => {
      const on = out.includes(k);
      if (!on && out.length >= game.bowl.length) return;
      out = on ? out.filter((x) => x !== k) : [...out, k];
      b.setAttribute('aria-pressed', String(!on)); $('swap-go').disabled = !out.length;
      $('swap-go').textContent = out.length ? 'Swap ' + count(out.length, 'letter', 'letters') : 'Swap';
    });
    return b;
  }));
  $('swap-go').hidden = !some; $('swap-go').disabled = true; $('swap-go').textContent = 'Swap';
  $('swap-box').showModal();
});
$('swap-go').addEventListener('click', () => {
  $('swap-box').close();
  game.hands[game.turn] = slots.map((s) => s.c);
  const n = trade(game.turn, out);
  pass((two() ? game.names[game.turn] : 'You') + ' swapped ' + count(n, 'letter', 'letters') + '.');
});
$('swap-skip').addEventListener('click', () => { $('swap-box').close(); pass((two() ? game.names[game.turn] : 'You') + ' skipped a turn.'); });

const fresh = (who, names) => wordsFor(size, () => { begin(who, names, size); draw(); save(); });
let size; // the tray picked for the next game
function pickSize(s) { size = s; document.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === s))); }
document.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => pickSize(b.dataset.size)));
document.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); fresh(b.dataset.who, ['You', R.PLAYERS[b.dataset.who].name]); }));
const chooseWho = () => { pickSize(game.size); $('clears').hidden = game.over || !game.turns[0]; $('ask').showModal(); };
$('new').addEventListener('click', chooseWho);
$('other').addEventListener('click', () => { $('over').close(); chooseWho(); });
$('again').addEventListener('click', () => { $('over').close(); size = game.size; fresh(game.who, game.names); });
$('ask-two').addEventListener('click', () => {
  $('ask').close();
  let was = null; try { was = JSON.parse(load(NAMES)); } catch (e) { /* no names yet */ }
  for (const k of [0, 1]) if (Array.isArray(was) && typeof was[k] === 'string') $('who' + k).value = was[k];
  $('people').showModal();
});
$('people-go').addEventListener('click', () => {
  const names = [0, 1].map((k) => $('who' + k).value.trim().slice(0, 14));
  store(NAMES, JSON.stringify(names));
  $('people').close();
  // "You" would read wrongly when the phone changes hands.
  fresh('two', names.map((n, k) => (n && n.toLowerCase() !== 'you' ? n : 'Player ' + (k + 1))));
});
$('help-open').addEventListener('click', () => $('help').showModal());
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

// A keyboard works too: arrows, letters, Backspace and Enter. Space turns the arrow.
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || !myTurn()) return;
  const move = { ArrowUp: -R.N, ArrowDown: R.N, ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (move) {
    e.preventDefault();
    let j = cursor < 0 ? R.MIDDLE : beside(cursor, move);
    while (j >= 0 && !free(j)) j = beside(j, move);
    if (j >= 0) { cursor = j; picked = -1; closeTo(j); weigh(); cells[j].focus({ preventScroll: true }); }
  } else if (/^[a-z]$/i.test(e.key) && cursor >= 0) {
    const l = e.key.toLowerCase(), find = (c) => slots.findIndex((s) => s.i < 0 && s.c === c);
    const k = find(l);
    if (k >= 0) return place(k, cursor, true);
    const b = find('?');
    if (b < 0) return say('You don’t have ' + ('AEFHILMNORSX'.includes(l.toUpperCase()) ? 'an ' : 'a ') + cap(l) + '.');
    slots[b].i = cursor; slots[b].as = l.toUpperCase(); cursor = onward(cursor); clearHint(); if (cursor >= 0) closeTo(cursor); weigh();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    const mine = laid().map((p) => p.i).sort((a, b) => a - b).pop();
    if (mine !== undefined) { cursor = mine; giveBack(mine); }
  } else if (e.key === 'Enter' && laid().length && !(e.target.closest && e.target.closest('.acts, header'))) { e.preventDefault(); play(); }
  else if (e.key === ' ' && cursor >= 0 && !(e.target.closest && e.target.closest('.acts, header'))) { e.preventDefault(); down = !down; weigh(); }
});

// The squares are as big as the room allows. Measured here because older iPads can't work it out in the stylesheet.
function fit() {
  const wide = matchMedia('(orientation: landscape)').matches, high = innerHeight, across = document.documentElement.clientWidth || innerWidth;
  const tall = (el) => el.getBoundingClientRect().height;
  const rim = $('window').parentNode.offsetWidth - $('window').offsetWidth || 16;
  const measure = () => {
    const w = wide ? across - 320 - (high >= 600 ? 160 : 24) : across - 4;
    const h = wide ? high - 12 : high - tall(document.querySelector('header')) - tall(document.querySelector('.scores')) - tall(document.querySelector('footer')) - 4;
    cell = Math.max({ 9: 32, 11: 26, 15: 20 }[R.N], Math.min(68, Math.floor(Math.min(w - rim, h - rim) / R.N * 4) / 4));
  };
  $('zoom').hidden = true;
  measure();
  if (canZoom()) { $('zoom').hidden = false; measure(); }
  document.body.style.setProperty('--cell', cell + 'px');
  $('window').classList.toggle('zooms', canZoom());
  if (near) frame(near.x, near.y); else move();
}
addEventListener('resize', fit);
let was = null;
try { was = JSON.parse(load(SAVE)).size; } catch (e) { /* no game yet */ }
wordsFor(was, () => {
  resume();
  draw();
  save();
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  if (!two()) tellIfStuck();
});
// Once the game is up and quiet, put the meanings by for later.
setTimeout(Meanings.keep, 4000);
})();
