// Draws the game and handles taps, drags and the buttons. The rules are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-solitaire.game.v1';
const FOUR = 'tablecloth-solitaire.fourColors';
const WINNABLE = 'tablecloth-solitaire.winnableOnly';
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const $ = (id) => document.getElementById(id);
const pip = (s) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + SUITS[s] + '"></use></svg>';
const board = $('board');
const deck = $('deck');
const winnable = $('winnable');
const START = 'Tap a card to move it.';

let game, past, msg, moved, hinted, deckHint, wonShown;

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store(SAVE, JSON.stringify({ game, past: past.slice(-200) }));

const random = () => crypto.getRandomValues(new Uint32Array(1))[0];

function begin(text) {
  game = R.dealGame(winnable.checked ? R.winnableSeed(random) : random());
  past = []; msg = text; moved = []; hinted = []; deckHint = false; wonShown = false;
}
function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    if (was && R.isWhole(was.game) && !R.isWon(was.game)) {
      begin('Here’s your game, where you left it.');
      game = was.game;
      past = Array.isArray(was.past) ? was.past.filter((p) => R.isWhole(p)) : [];
      return;
    }
  } catch (e) { /* unreadable save: deal a new game */ }
  begin(START);
}

// One element for each card. They stay put in the page, so a move can slide.
const suitSlots = [0, 1, 2, 3].map((s) => '<div class="slot" style="--x:' + (3 + s) + '">' + pip(s) + '</div>');
const plainSlots = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]
  .map(([x, r]) => '<div class="slot" style="--x:' + x + ';--r:' + r + '"></div>');
deck.insertAdjacentHTML('beforebegin', suitSlots.concat(plainSlots).join(''));
const cards = Array.from({ length: 52 }, (_, id) => {
  const s = R.suitOf(id);
  const el = document.createElement('div');
  el.innerHTML = '<button type="button"><span class="top"><span>' + RANKS[R.rankOf(id)] + '</span>' + pip(s) + '</span><span class="pip">' + pip(s) + '</span></button><div class="back"></div>';
  const button = el.firstChild;
  button.addEventListener('click', () => tap(el.src));
  deck.before(el);
  return { id, el, button, base: 'card ' + SUITS[s] + (s % 2 ? ' red' : '') };
});

function place(id, src, x, r, d, u, z, up, off, at) {
  const { el, button, base } = cards[id];
  el.src = src;
  const lift = moved.includes(id) ? 300 : 0;
  el.className = base + (up ? '' : ' down') + (hinted.includes(id) ? ' hint' : '');
  for (const [k, v] of [['--x', x], ['--r', r], ['--d', d], ['--u', u], ['--z', z + lift]]) el.style.setProperty(k, v);
  el.style.transform = '';
  button.disabled = off;
  button.setAttribute('aria-label', 'The ' + R.nameOf(id) + ', ' + at);
}
function draw() {
  const g = game;
  g.s.forEach((id, i) => place(id, null, 0, 0, 0, 0, i + 1, false, true, 'in the deck'));
  g.w.forEach((id, i) => place(id, { k: 'w' }, 1, 0, 0, 0, i + 1, true, i < g.w.length - 1, 'turned over from the deck'));
  g.f.forEach((n, s) => {
    for (let r = 0; r < n; r++) place(s * 13 + r, { k: 'f', c: s }, 3 + s, 0, 0, 0, r + 1, true, r < n - 1, 'at the top');
  });
  let most = 0, deepD = 6, deepU = 0;
  g.t.forEach((col, c) => {
    let d = 0, u = 0;
    col.forEach((x, i) => {
      place(x.id, { k: 't', c, i }, c, 1, d, u, i + 1, x.up, !x.up, 'column ' + (c + 1));
      const depth = d * 0.155 + u * 0.5;
      if (depth > most) { most = depth; deepD = d; deepU = u; }
      if (x.up) u++; else d++;
    });
  });
  if (most < 0.93) { deepD = 6; deepU = 0; }
  board.style.setProperty('--deep-d', deepD);
  board.style.setProperty('--deep-u', deepU);
  const refill = !g.s.length && g.w.length > 0;
  deck.textContent = refill ? 'Go again' : '';
  deck.setAttribute('aria-label', g.s.length ? 'Deck, ' + g.s.length + ' cards left. Turn one over.' : refill ? 'Go again through the deck' : 'The deck is empty');
  deck.classList.toggle('hint', deckHint);
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
  $('finish').hidden = !R.isOpen(g);
  if (R.isWon(g) && !wonShown) { wonShown = true; $('won').showModal(); }
}

function say(text) { msg = text; hinted = []; deckHint = false; draw(); }
function commit(next, text, ids) {
  past.push(game);
  game = next; moved = ids;
  say(text);
  save();
}
function play(src, dest) {
  const run = R.runOf(game, src);
  commit(R.applyMove(game, src, dest), 'Moved the ' + R.nameOf(run[0]) + (dest.k === 'f' ? ' to the top.' : ' to column ' + (dest.c + 1) + '.'), run);
}
function tap(src) {
  if (dragged) return;
  const dest = R.bestSpot(game, src);
  if (dest) play(src, dest);
  else say('The ' + R.nameOf(R.runOf(game, src)[0]) + ' has nowhere to go yet.');
}
function turnOver() {
  if (!game.s.length && !game.w.length) return say('The deck is empty.');
  const refill = !game.s.length;
  const next = R.drawCard(game);
  const top = next.w[next.w.length - 1];
  commit(next, refill ? 'The deck is full again.' : 'You turned over the ' + R.nameOf(top) + '.', refill ? [] : [top]);
}
function undo() {
  if (!past.length) return say('There’s nothing to undo.');
  game = past.pop(); moved = []; wonShown = false;
  say('Took back your last move.');
  save();
}
function hint() {
  const h = R.findHint(game);
  if (!h) return say('I can’t find a move that helps. Try Undo or a new game.');
  if (h.draw) { say(''); deckHint = true; msg = 'Tap the deck for another card.'; return draw(); }
  const run = R.runOf(game, h.src);
  const col = h.dest.k === 't' ? game.t[h.dest.c] : null;
  const target = col && col.length ? col[col.length - 1].id : null;
  const where = !col ? 'can go to the top' : target === null ? 'can go in the empty column' : 'goes on the ' + R.nameOf(target);
  deckHint = false;
  hinted = run.concat(target === null ? [] : [target]);
  msg = 'The ' + R.nameOf(run[0]) + ' ' + where + '.';
  draw();
}
function finish() {
  let g = game;
  while (!R.isWon(g)) {
    const h = R.findHint(g);
    if (!h || h.draw) break;
    g = R.applyMove(g, h.src, h.dest);
  }
  commit(g, 'All the cards are home.', []);
}
function deal() {
  begin('New cards. Tap one to move it.');
  draw();
  save();
}

// Dragging. A press that moves less than 8 pixels is still a tap.
let held = null, dragged = false;
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  const card = cards.find((c) => c.el.contains(e.target));
  if (!card || !card.el.src) return;
  const ids = R.runOf(game, card.el.src);
  if (!ids.length) return;
  held = { ids, src: card.el.src, x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!dragged && Math.hypot(dx, dy) < 8) return;
  if (!dragged) {
    dragged = true;
    say(msg);
    held.ids.forEach((id, i) => { cards[id].el.classList.add('held'); cards[id].el.style.setProperty('--z', 500 + i); });
  }
  held.ids.forEach((id) => { cards[id].el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
});
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { src, ids } = held;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  if (cancelled) return draw();
  const box = board.getBoundingClientRect();
  const unit = box.width / 7;
  const c = Math.max(0, Math.min(6, Math.floor((e.clientX - box.left) / unit)));
  const onTop = e.clientY - box.top < unit * 1.4;
  const dest = onTop ? (c >= 3 ? { k: 'f', c: R.suitOf(ids[0]) } : null) : { k: 't', c };
  if (dest && R.isLegal(game, src, dest)) return play(src, dest);
  const home = !dest || (dest.k === src.k && dest.c === src.c);
  say(home ? START : 'The ' + R.nameOf(ids[0]) + ' can’t go there.');
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

deck.addEventListener('click', turnOver);
$('undo').addEventListener('click', undo);
$('hint').addEventListener('click', hint);
$('finish').addEventListener('click', finish);
$('new').addEventListener('click', () => (past.length && !R.isWon(game) ? $('ask').showModal() : deal()));
$('help-open').addEventListener('click', () => $('help').showModal());
$('deal').addEventListener('click', () => { $('ask').close(); deal(); });
$('again').addEventListener('click', () => { $('won').close(); deal(); });
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

const four = $('four');
four.checked = load(FOUR) === 'yes';
const paint = () => board.classList.toggle('four', four.checked);
four.addEventListener('change', () => { store(FOUR, four.checked ? 'yes' : 'no'); paint(); });
paint();

// Changing this leaves the cards on the table alone. The next deal follows it.
winnable.checked = load(WINNABLE) !== 'no';
winnable.addEventListener('change', () => store(WINNABLE, winnable.checked ? 'yes' : 'no'));

resume();
draw();
save();
})();
