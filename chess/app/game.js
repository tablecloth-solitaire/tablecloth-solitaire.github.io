// Draws the board and handles taps, drags, keys and the buttons. The rules and the computer player are in rules.js, the pictures in pieces.js.
(() => {
const R = Rules, W = 0, B = R.BLACK;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-chess.game.v1', SIDE = 'tablecloth-chess.side', TURN = 'tablecloth-chess.turn', WARN = 'tablecloth-chess.warn';
const $ = (id) => document.getElementById(id), board = $('board'), main = $('table');
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const letter = (x) => ' PNBRQK'[x & 7], called = (x) => Pieces.names[letter(x)], color = (side) => (side ? 'Black' : 'White');
const show = (id) => { $(id).showModal(); $(id).scrollTop = 0; };

let g, level, side;               // the game, who you're playing ('two' is two people), and your side
let picked = -1, hint = null, risky = [], msg = '', flip = false, focus = 4, job = 0; // what's showing; job counts up whenever a waiting computer or hint should be forgotten
let wanted = load(SIDE) === 'black' ? B : W; // the side to play in the next game
const two = () => level === 'two';
const yours = () => !R.over(g) && (two() || g.p.turn === side);
const save = () => store(SAVE, JSON.stringify({ level, side, list: g.list }));

/* The squares are buttons. The pieces lie in a layer above them and slide from square to square. */

const cells = new Map();
for (const s of R.SQUARES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.addEventListener('click', () => { if (!dragged) tap(s); });
  board.append(b); cells.set(s, b);
}
const spot = (s) => (flip ? [7 - (s & 7), s >> 4] : [s & 7, 7 - (s >> 4)]);
let men = [];
// Moves the drawn pieces to where the game says they are: each one that's still in place stays, the others slide to the nearest empty place of their kind.
function settle() {
  const need = new Map(R.SQUARES.filter((s) => g.p.b[s]).map((s) => [s, g.p.b[s]])), loose = [];
  for (const m of men) if (need.get(m.sq) === m.kind) need.delete(m.sq); else loose.push(m);
  const far = (a, b) => Math.abs((a & 7) - (b & 7)) + Math.abs((a >> 4) - (b >> 4));
  for (const [s, kind] of need) {
    const near = loose.filter((m) => m.kind === kind).sort((a, b) => far(a.sq, s) - far(b.sq, s))[0];
    if (near) { near.sq = s; loose.splice(loose.indexOf(near), 1); continue; }
    const el = document.createElement('div');
    el.innerHTML = Pieces.svg(letter(kind), kind & B);
    board.append(el); men.push({ el, kind, sq: s });
  }
  for (const m of loose) { men.splice(men.indexOf(m), 1); m.el.className = 'piece gone'; setTimeout(() => m.el.remove(), 320); }
}
function draw() {
  const p = g.p, last = g.list[g.list.length - 1], was = last ? [R.at(last.slice(0, 2)), R.at(last.slice(2, 4))] : [];
  const goes = new Set(picked >= 0 ? R.legal(p).filter((m) => R.from(m) === picked).map(R.to) : hint ? [hint.to] : []);
  const bad = R.inCheck(p) ? p.king[p.turn >> 3] : -1;
  settle();
  for (const [s, b] of cells) {
    const [x, y] = spot(s), kind = p.b[s];
    b.style.left = `calc(var(--s)*${x})`; b.style.top = `calc(var(--s)*${y})`;
    // Taking a pawn in passing lands on an empty square, so it gets a dot like any other empty square.
    b.className = ['sq', (s >> 4) + s & 1 ? '' : 'dark', was.includes(s) ? 'last' : '', s === bad ? 'alarm' : '', s === picked ? 'picked' : '', hint && hint.from === s ? 'hinted' : '', goes.has(s) ? (kind ? 'take' : 'go') : ''].filter(Boolean).join(' ');
    b.tabIndex = s === focus ? 0 : -1;
    b.setAttribute('aria-label', R.nameOf(s) + (kind ? ', ' + color(kind & B).toLowerCase() + ' ' + called(kind) : '') + (s === picked ? ', picked' : goes.has(s) ? ', can go here' : ''));
  }
  for (const m of men) {
    const [x, y] = spot(m.sq);
    m.el.className = ['piece', m.sq === picked ? 'lift' : '', hint && hint.from === m.sq ? 'nod' : '', risky.includes(m.sq) ? 'risk' : ''].filter(Boolean).join(' ');
    m.el.style.setProperty('--x', x); m.el.style.setProperty('--y', y); m.el.style.transform = '';
  }
  drawTaken();
  $('level').textContent = two() ? 'Two players' : R.LEVELS[level].name;
  $('undo').disabled = !canUndo(); $('hint').disabled = !!R.over(g);
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(text) { msg = text; draw(); }

// The pieces each side has taken, the big ones first, and how far ahead that side is in the usual counting (pawn 1, knight and bishop 3, rook 5, queen 9).
function drawTaken() {
  const left = { 0: {}, 8: {} }, sum = { 0: 0, 8: 0 }, full = { Q: 1, R: 2, B: 2, N: 2, P: 8 }, value = { Q: 9, R: 5, B: 3, N: 3, P: 1 };
  for (const s of R.SQUARES) { const x = g.p.b[s]; if (x && (x & 7) !== R.K) { const l = letter(x); left[x & B][l] = (left[x & B][l] || 0) + 1; sum[x & B] += value[l]; } }
  for (const [el, by] of [[$('top-taken'), flip ? W : B], [$('low-taken'), flip ? B : W]]) {
    const lost = by ^ B, ahead = sum[by] - sum[lost];
    const extra = Object.keys(full).reduce((n, l) => n + Math.max(0, (left[lost][l] || 0) - full[l]), 0); // pawns that turned into something weren't taken
    el.innerHTML = Object.keys(full).map((l) => Pieces.svg(l, lost).repeat(Math.max(0, full[l] - (left[lost][l] || 0) - (l === 'P' ? extra : 0)))).join('') + (ahead > 0 ? `<b>+${ahead}</b>` : '');
    el.setAttribute('aria-label', color(by) + (ahead > 0 ? ' is ahead by ' + ahead : '') );
  }
}
// The squares are as big as the space allows, in whole pixels. The rows of taken pieces only show where they don't make the board smaller.
function fit() {
  const w = main.clientWidth - 12, h = main.clientHeight - 12;
  if (w <= 0 || h <= 0) return;
  const rows = h - 104 >= Math.min(w, 768) - 8;
  $('top-taken').hidden = $('low-taken').hidden = !rows;
  const size = Math.max(28, Math.min(96, Math.floor(Math.min(w, h) / 8))) + 'px';
  if (board.style.getPropertyValue('--s') === size) return;
  // The board changes size at once. Only moves slide.
  board.classList.add('still'); board.style.setProperty('--s', size); void board.offsetWidth; board.classList.remove('still');
}

/* Playing */

const an = (x) => (two() ? '' : 'your ') + called(x);
const list = (names) => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]);
function drop() { picked = -1; hint = null; }
// What to say when it's your turn: check first, then a warning, then what just happened.
function turnText(before) {
  const p = g.p, check = R.inCheck(p), who = two() ? color(p.turn) + '’s turn.' : 'Your turn.', twice = g.seen.filter((x) => x === g.seen[g.seen.length - 1]).length === 2;
  if (check) return before + (two() ? 'Check! ' + color(p.turn) + '’s king is under attack.' : 'Check! Your king is under attack.');
  if (risky.length) return before + 'Your ' + list([...new Set(risky.map((s) => called(p.b[s])))]) + (risky.length > 1 ? ' are' : ' is') + ' in danger.';
  if (twice && g.list.length > 7) return before + 'You’ve both been here before. A third time is a draw.';
  return before + who;
}
const watch = () => { risky = !two() && $('warn').checked && yours() ? R.danger(g.p, side) : []; };
// Makes a move for whoever's turn it is, then sees what's next.
function commit(word) {
  const p = g.p, s = R.at(word.slice(0, 2)), t = R.at(word.slice(2, 4)), x = p.b[s], me = p.turn;
  const passing = (x & 7) === R.P && (s & 7) !== (t & 7) && !p.b[t], prey = passing ? R.P : p.b[t], castled = (x & 7) === R.K && Math.abs(s - t) === 2;
  if (!R.play(g, word)) return;
  drop(); job++; focus = t; save(); watch();
  const mine = two() || me === side, what = (two() ? color(me) : mine ? 'You' : 'The computer') + ' ';
  const into = word[4] ? ' and got a ' + Pieces.names[word[4].toUpperCase()] : '';
  let did = what + (castled ? 'castled. ' : prey ? 'took ' + (two() ? 'a ' : mine ? 'its ' : 'your ') + called(prey) + (into || (mine && !two() ? '' : ' with ' + (two() ? 'the ' : 'its ') + called(x))) + '. ' : 'moved ' + (two() ? 'the ' : mine ? 'your ' : 'its ') + called(x) + into + '. ');
  const end = R.over(g);
  if (end) { say(ending(end).title); const now = job; setTimeout(() => { if (job === now && !document.querySelector('dialog[open]')) finish(); }, 900); return; }
  if (yours()) { say(turnText(did)); if (two()) face(700); return; }
  say(did + (R.inCheck(g.p) ? 'Check! ' : '') + 'The computer is thinking.');
  computer();
}
// Runs a search in short stretches so the page stays quick, and forgets it if something else has happened since.
function search(kind, done) {
  const now = ++job, t = R.think(g, kind, chance);
  const go = () => {
    if (job !== now) return;
    const until = performance.now() + 12;
    let s;
    do s = t.next(); while (!s.done && performance.now() < until);
    if (s.done) done(s.value); else setTimeout(go, 0);
  };
  return go;
}
function computer() {
  const began = performance.now();
  const go = search(level, (m) => { const now = job; setTimeout(() => { if (job === now) commit(R.spell(m)); }, Math.max(0, 700 - (performance.now() - began))); });
  // The search starts once your own piece has finished sliding.
  setTimeout(go, calm() ? 0 : 300);
}
// Two people with "turn the board" on: it turns a moment after the move, so that you can see what was played.
function face(wait) {
  const want = two() ? $('turn').checked && g.p.turn === B : side === B, now = job;
  if (want === flip) return;
  const turn = () => { if (job !== now) return; flip = want; board.classList.add('still'); draw(); void board.offsetWidth; board.classList.remove('still'); };
  if (wait) setTimeout(turn, wait); else turn();
}
function tap(s) {
  if (R.over(g)) return finish();
  if (!yours()) return say('The computer is thinking.');
  const p = g.p, x = p.b[s];
  focus = s;
  if (picked >= 0 && picked !== s) { const ways = R.legal(p).filter((m) => R.from(m) === picked && R.to(m) === s); if (ways.length) return play(ways); }
  if (hint && hint.to === s && picked < 0) { const ways = R.legal(p).filter((m) => R.from(m) === hint.from && R.to(m) === s); if (ways.length) return play(ways); }
  if (x && (x & B) === p.turn) {
    const was = picked; drop();
    if (was === s) return say(turnText(''));
    const n = R.legal(p).filter((m) => R.from(m) === s).length;
    if (!n) return say(R.inCheck(p) ? 'That one can’t help. Your king is in check, so you have to save it first.' : R.moves(p).some((m) => R.from(m) === s) ? 'That ' + called(x) + ' has to stay. Moving it would let your king be taken.' : 'That ' + called(x) + ' can’t move just now.');
    picked = s;
    return say('Tap a yellow dot to move your ' + called(x) + '.');
  }
  if (picked >= 0) return say('Your ' + called(p.b[picked]) + ' can’t go there. ' + (R.inCheck(p) ? 'Your king is in check.' : 'Tap a yellow dot.'));
  say(x ? 'That’s ' + (two() ? 'the other side’s ' : 'the computer’s ') + called(x) + '. Tap one of ' + (two() ? color(p.turn) + '’s pieces.' : 'your own pieces.') : 'Tap the piece you want to move.');
}
let waiting = null; // a move that needs an answer first: what a pawn becomes, or whether a draw is all right
function play(ways) {
  const m = ways[0];
  if (R.into(m)) {
    waiting = R.spell(m).slice(0, 4);
    document.querySelectorAll('[data-into]').forEach((b) => { b.innerHTML = Pieces.svg(b.dataset.into, g.p.turn) + Pieces.names[b.dataset.into][0].toUpperCase() + Pieces.names[b.dataset.into].slice(1); });
    draw(); return show('become');
  }
  careful(R.spell(m));
}
// Leaving a computer that's losing with no move at all is a draw. That's an easy way to lose a win, so it asks first.
function careful(word) {
  if (!two() && $('warn').checked) {
    const p = g.p, m = R.legal(p).find((x) => R.spell(x) === word), good = R.worth(p) > 300;
    R.make(p, m); const stuck = !R.legal(p).length && !R.inCheck(p); R.unmake(p);
    if (stuck && good) { waiting = word; draw(); return show('sure'); }
  }
  commit(word);
}
document.querySelectorAll('[data-into]').forEach((b) => b.addEventListener('click', () => { const w = waiting; $('become').close(); if (w) careful(w + b.dataset.into.toLowerCase()); }));
$('anyway').addEventListener('click', () => { const w = waiting; $('sure').close(); if (w) commit(w); });
for (const id of ['become', 'sure']) $(id).addEventListener('close', () => { if (!$('sure').open) setTimeout(() => { if (!$('sure').open && !$('become').open) waiting = null; }, 0); });

// How many moves Undo takes back: against the computer, its move and yours, so that it's your turn again.
function backBy() {
  const n = g.list.length;
  if (two()) return Math.min(1, n);
  const by = g.p.turn === side ? 2 : 1;
  return by <= n ? by : 0;
}
const canUndo = () => backBy() > 0;
function undo() {
  const n = backBy();
  if (!n) return say('There’s nothing to undo.');
  drop(); job++;
  for (let i = 0; i < n; i++) R.back(g);
  save(); watch();
  say(two() ? 'Took back the last move. ' + color(g.p.turn) + '’s turn.' : 'Took back your last move. Try something else.');
  face(0);
}

/* Hints: the move the computer would pick for you, and why */

function why(m) {
  const p = g.p, x = p.b[R.from(m)], y = R.kindOf(m) === 2 ? R.P : p.b[R.to(m)], name = called(x), was = R.danger(p, p.turn).includes(R.from(m)), check = R.inCheck(p);
  const free = y && R.swap(p, R.to(m)) >= R.WORTH[y & 7];
  R.make(p, m);
  const done = !R.legal(p).length && R.inCheck(p), gives = R.inCheck(p); R.unmake(p);
  const them = two() ? 'the ' : 'its ';
  if (done) return 'Move your ' + name + ' here. That’s checkmate!';
  if (R.into(m)) return 'Move this pawn to the end, and it turns into a queen.';
  if (y && free) return 'Take ' + them + called(y) + ' with your ' + name + '. You come out ahead.';
  if (check) return y ? 'Take ' + them + called(y) + '. That gets your king out of check.' : 'Move your ' + name + ' here to get your king out of check.';
  if (y) return 'I’d take ' + them + called(y) + ' with your ' + name + '. It’s a fair swap.';
  if (was) return 'Move your ' + name + ' here, out of danger.';
  if (R.kindOf(m) === 3) return 'Castle: move your king two squares, and the rook hops over. It keeps your king safe.';
  if (gives) return 'Move your ' + name + ' here. It puts the other king in check.';
  if ((x & 7) === R.N || (x & 7) === R.B) return 'I’d move your ' + name + ' here, where it can do more.';
  if ((x & 7) === R.P) return 'I’d move this pawn. ' + (g.list.length < 16 ? 'It makes room for your other pieces.' : 'It gets a step closer to the far end.');
  return 'I’d move your ' + name + ' here.';
}
function help() {
  if (R.over(g)) return;
  if (!yours()) return say('The computer is thinking.');
  drop(); say('Let me look.');
  setTimeout(search('hint', (m) => { hint = { from: R.from(m), to: R.to(m) }; focus = hint.from; say(why(m)); }), 30);
}

/* The end of a game, and starting another */

function ending(end) {
  const lost = g.p.turn; // in a checkmate, the side to move has lost
  if (end === 'mate') return two() ? { title: 'Checkmate! ' + color(lost ^ B) + ' wins!', text: color(lost) + '’s king is under attack and has nowhere to go.' }
    : lost === side ? { title: 'Checkmate. The computer won this one.', text: 'Your king is under attack and has nowhere to go. You can take back your last move and try again.' }
    : { title: 'Checkmate! You won!', text: 'The computer’s king is under attack and has nowhere to go.' };
  const who = two() ? color(lost) + ' has' : lost === side ? 'You have' : 'The computer has';
  return { title: 'It’s a draw', text: { stalemate: who + ' no move to make and isn’t in check. That’s called stalemate, and nobody wins.', few: 'There aren’t enough pieces left for either side to checkmate.', three: 'The same position has come up three times, so nobody wins.', fifty: 'Fifty moves each without a pawn moving or a piece being taken, so nobody wins.' }[end] };
}
function finish() {
  const end = R.over(g);
  if (!end || $('end').open) return;
  const e = ending(end), won = end === 'mate' && (two() || g.p.turn !== side);
  $('end-title').textContent = e.title; $('end-text').textContent = e.text;
  $('end-back').hidden = won;
  $('end-again').firstChild.textContent = two() ? 'Play another game' : 'Play ' + R.LEVELS[level].name + ' again';
  show('end');
}
function begin(l) {
  job++; drop(); level = l; side = wanted; g = R.game(); risky = []; focus = 4;
  save();
  flip = false; board.classList.add('still'); draw(); face(0); void board.offsetWidth; board.classList.remove('still');
  if (yours()) return say(two() ? 'White goes first. Tap a piece to see where it can go.' : 'You go first. Tap a piece to see where it can go.');
  say('The computer is White, so it goes first.'); computer();
}
function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    if (['easy', 'medium', 'hard', 'top', 'two'].includes(was.level) && (was.side === W || was.side === B) && Array.isArray(was.list) && was.list.length < 2000) {
      const old = R.game(was.list);
      if (old) {
        g = old; level = was.level; side = was.side; watch(); flip = two() ? $('turn').checked && g.p.turn === B : side === B;
        const end = R.over(g);
        if (end) { say(ending(end).title); return finish(); }
        if (!yours()) { say('Here’s your game. The computer is thinking.'); return computer(); }
        return say(turnText(g.list.length ? 'Here’s your game. ' : ''));
      }
    }
  } catch (e) { /* unreadable save: start a new game */ }
  begin('easy');
}
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); begin(b.dataset.level); }));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
const ask = () => { $('clears').hidden = !g.list.length || !!R.over(g); $('keep').textContent = R.over(g) ? 'Back to the board' : 'Keep playing this one'; show('ask'); };
$('new').addEventListener('click', ask);
$('end-again').addEventListener('click', () => { $('end').close(); begin(level); });
$('end-back').addEventListener('click', () => { $('end').close(); undo(); });
$('end-other').addEventListener('click', () => { $('end').close(); ask(); });
$('help-open').addEventListener('click', () => show('help'));
$('undo').addEventListener('click', undo);
$('hint').addEventListener('click', help);
const mark = () => document.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === (wanted ? 'black' : 'white'))));
document.querySelectorAll('[data-side]').forEach((b) => b.addEventListener('click', () => { wanted = b.dataset.side === 'black' ? B : W; store(SIDE, b.dataset.side); mark(); }));
mark();
document.querySelectorAll('[data-man]').forEach((el) => { el.insertAdjacentHTML('afterbegin', Pieces.svg(el.dataset.man[0], el.dataset.man[1] === 'b')); });
// The switches show in more than one window, so each pair is kept the same.
for (const [key, id, usual] of [[TURN, 'turn', false], [WARN, 'warn', true]]) {
  const boxes = document.querySelectorAll('[data-switch=' + id + ']'), was = load(key);
  boxes.forEach((x) => { x.checked = was ? was === 'yes' : usual; x.addEventListener('change', () => { boxes.forEach((y) => { y.checked = x.checked; }); store(key, x.checked ? 'yes' : 'no'); watch(); draw(); face(0); }); });
}

/* Dragging: press a piece and slide it. A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
const under = (e) => { const r = board.getBoundingClientRect(), n = r.width / 8, x = Math.floor((e.clientX - r.left) / n), y = Math.floor((e.clientY - r.top) / n); return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : flip ? y * 16 + 7 - x : (7 - y) * 16 + x; };
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  const s = under(e), x = s >= 0 && g.p.b[s];
  if (x && yours() && (x & B) === g.p.turn) held = { s, x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!dragged) {
    if (Math.hypot(dx, dy) < 8 || !yours()) return;
    if (picked !== held.s) { drop(); tap(held.s); }
    if (picked !== held.s) { held = null; return; }
    dragged = true;
  }
  const m = men.find((q) => q.sq === held.s), [x, y] = spot(held.s);
  m.el.classList.add('held');
  m.el.style.transform = `translate(calc(var(--s)*${x} + ${dx}px),calc(var(--s)*${y} + ${dy}px))`;
});
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { s } = held; held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  const t = under(e);
  if (cancelled || t < 0 || t === s) return draw();
  const ways = R.legal(g.p).filter((m) => R.from(m) === s && R.to(m) === t);
  if (ways.length) return play(ways);
  say('Your ' + called(g.p.b[s]) + ' can’t go there. ' + (R.inCheck(g.p) ? 'Your king is in check.' : 'Try a yellow dot.'));
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

// A keyboard works too: arrows move around the board, Space or Enter picks and places, Escape puts a piece back, H is a hint, U takes back.
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = { arrowup: 16, arrowdown: -16, arrowleft: -1, arrowright: 1 }[k];
  if (step) {
    e.preventDefault();
    const s = focus + (flip ? -step : step);
    if ([...cells.values()].includes(document.activeElement) && !(s & 136)) focus = s;
    draw(); cells.get(focus).focus();
  } else if (k === 'escape' && picked >= 0) { drop(); say(turnText('')); } else if (k === 'h') help(); else if (k === 'u') undo();
});

resume();
fit();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(main); else addEventListener('resize', fit);
})();
