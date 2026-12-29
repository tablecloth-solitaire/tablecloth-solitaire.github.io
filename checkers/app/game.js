// Draws the game and handles taps, drags, keys and the buttons. The rules and the computer player are in rules.js, the pieces in caps.js.
(() => {
const R = Rules, { RED, CREAM } = R;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-checkers.game.v1', TURN = 'tablecloth-checkers.turnBoard';
const $ = (id) => document.getElementById(id);
const board = $('board'), main = $('table');
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const show = (id) => { $(id).showModal(); $(id).scrollTop = 0; };
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let game;          // what's saved: the level (or 'two'), who started, and every move so far
let now;           // where those moves leave the board, worked out by the rules
let trail = [];    // the squares of the move you're in the middle of: the piece you picked, then each landing
let hintTo = -1, glow = [], last = [];  // the hint's square, pieces to point out, the last move
let msg = '', busy = false, timer = 0, at = -1, flipped = false, size = 40;

const two = () => game.level === 'two';
const you = () => two() || now.side === RED;
const mine = () => !busy && !now.result && you();
const save = () => store(SAVE, JSON.stringify(game));
const NAME = { 1: 'Red', '-1': 'Cream' };
const whose = (s) => (two() ? NAME[s] : s === RED ? 'You' : 'The computer');
const many = (n, what) => (n === 1 ? 'one' : n === 2 ? 'two' : n === 3 ? 'three' : n) + ' ' + what + (n === 1 ? '' : 's');

/* The board: 64 squares that stay put, and a layer of pieces that slide over them. */

const cells = Array.from({ length: 64 }, (_, i) => {
  const el = document.createElement(R.isDark(i) ? 'button' : 'div');
  el.className = 'sq';
  if (R.isDark(i)) { el.type = 'button'; el.addEventListener('click', () => { if (!dragged) tap(i); }); }
  board.append(el);
  return el;
});
let men = []; // { sq, p, el }
const spot = (i) => (flipped ? 63 - i : i);
function put(man) {
  man.el.style.setProperty('--x', spot(man.sq) & 7);
  man.el.style.setProperty('--y', spot(man.sq) >> 3);
}
// Makes the pieces match a board. If one moved, it slides; the ones that were taken fade out.
function set(b, from = -1, to = -1) {
  const moved = men.find((m) => m.sq === from);
  if (moved) moved.sq = to;
  men = men.filter((m) => {
    if (b[m.sq] * m.p > 0) return true;
    m.el.classList.add('gone');
    setTimeout(() => m.el.remove(), 320);
    return false;
  });
  for (const i of R.DARK) if (b[i]) {
    let m = men.find((x) => x.sq === i);
    if (!m) { m = { sq: i, p: 0, el: document.createElement('div') }; m.el.className = 'piece'; board.append(m.el); men.push(m); }
    if (m.p !== b[i]) { m.p = b[i]; m.el.innerHTML = Caps.svg(m.p); }
    put(m);
  }
}
// The board part way through a jump. Nothing is crowned until the move is over.
function midway() {
  const b = now.board.slice(), p = b[trail[0]];
  if (trail.length < 2) return b;
  b[trail[0]] = 0;
  for (const sq of R.takenBy(trail)) b[sq] = 0;
  b[trail[trail.length - 1]] = p;
  return b;
}
const starts = (m) => trail.every((sq, k) => m[k] === sq);
const options = () => R.movesOf(now.board, now.side);
const landings = () => (trail.length ? options().filter((m) => starts(m) && m.length > trail.length).map((m) => m[trail.length]) : []);

function draw() {
  const b = midway(), go = mine() ? (hintTo >= 0 ? [hintTo] : landings()) : [], here = trail[trail.length - 1];
  if (at < 0) at = 40;
  for (const i of R.DARK) {
    const c = cells[i], p = b[i], s = spot(i);
    c.className = ['sq dark', last.includes(i) ? 'last' : '', i === here ? 'picked' : '', glow.includes(i) ? 'hinted' : '', go.includes(i) ? 'go' : ''].filter(Boolean).join(' ');
    c.tabIndex = i === at ? 0 : -1;
    c.setAttribute('aria-label', 'Row ' + ((s >> 3) + 1) + ', square ' + ((s & 7) + 1) + ': ' + (p ? NAME[Math.sign(p)].toLowerCase() + (Math.abs(p) === 2 ? ' king' : ' piece') : 'empty') + (i === here ? ', picked' : '') + (go.includes(i) ? ', you can go here' : ''));
  }
  for (const m of men) { m.el.classList.toggle('lift', m.sq === here); m.el.classList.toggle('nod', glow.includes(m.sq) || (hintTo >= 0 && m.sq === here)); }
  $('level').textContent = two() ? 'Two players' : R.LEVELS[game.level].name;
  $('red').textContent = R.count(b, RED); $('cream').textContent = R.count(b, CREAM);
  $('red-name').textContent = two() ? 'Red' : 'You'; $('cream-name').textContent = two() ? 'Cream' : 'Computer';
  $('hint').disabled = !mine();
  $('undo').disabled = trail.length < 2 && !canUndo();
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(text) { msg = text; draw(); }
function place() {
  flipped = two() && $('turn').checked && now.side === CREAM && !now.result;
  cells.forEach((c, i) => { c.style.left = 'calc(var(--s)*' + (spot(i) & 7) + ')'; c.style.top = 'calc(var(--s)*' + (spot(i) >> 3) + ')'; });
  men.forEach(put);
}
// The squares are made as big as the space between the top and the buttons allows. Measured here, because browsers differ.
function fit() {
  const w = main.clientWidth - 12, h = main.clientHeight - 14;
  size = Math.floor(Math.max(30, Math.min(w / 8, h / 8, 96)));
  board.style.setProperty('--s', size + 'px');
}

/* Your move */

const turnText = () => {
  const jump = R.isJump(options()[0]);
  if (two()) return NAME[now.side] + '’s turn.' + (jump ? ' There’s a jump to take.' : '');
  return 'Your turn.' + (jump ? ' You have a jump to take.' : '');
};
function clear() { trail = []; hintTo = -1; glow = []; }
function pick(i) {
  const all = options(), can = all.filter((m) => m[0] === i);
  clear(); at = i;
  if (can.length) {
    trail = [i];
    say('Tap ' + (new Set(landings()).size === 1 ? 'the' : 'a') + ' yellow dot to ' + (R.isJump(can[0]) ? 'jump.' : 'move there.'));
    return true;
  }
  if (R.isJump(all[0])) {
    glow = [...new Set(all.map((m) => m[0]))];
    say('When you can jump, you have to. ' + (glow.length > 1 ? 'The pieces on yellow can.' : 'The piece on yellow can.'));
  } else say('That one has nowhere to go just now. Try another.');
  return false;
}
function tap(i) {
  if (now.result) return say(resultText());
  if (busy || !you()) return;
  if (landings().includes(i)) return hop(i);
  if (trail.length > 1) return say('Keep going! That piece has another jump. Tap the yellow dot.');
  const p = now.board[i];
  if (p * now.side > 0) {
    if (trail[0] === i) { clear(); return say(turnText()); }
    pick(i); return;
  }
  at = i;
  if (p) return say(two() ? 'It’s ' + NAME[now.side] + '’s turn.' : 'That’s one of the computer’s. Yours are red.');
  if (trail.length) return say('It can’t go there. The yellow dots show where it can.');
  say('Tap one of ' + (two() ? 'the ' + NAME[now.side].toLowerCase() : 'your red') + ' pieces first.');
}
function hop(i) {
  const from = trail[trail.length - 1];
  trail.push(i); hintTo = -1; glow = []; at = i;
  set(midway(), from, i);
  const done = options().find((m) => R.same(m, trail));
  if (!done) return say('Good jump! That piece can go again. Tap the yellow dot.');
  commit(done);
}
function commit(m) {
  const side = now.side, was = now.board[m[0]], end = m[m.length - 1];
  game.moves.push(m); now = R.replay(game.first, game.moves); save();
  clear(); last = [m[0], end];
  set(now.board);
  const n = R.takenBy(m).length, king = now.board[end] !== was;
  let did = '';
  if (!two() && side === CREAM) did = 'The computer ' + (n ? 'jumped ' + many(n, 'piece') : 'moved') + (king ? ' and got a king' : '') + '. ';
  else if (king) did = (two() ? NAME[side] + ' has' : 'You have') + ' a new king! It can go backward too. ';
  else if (n > 1) did = many(n, 'piece').replace(/^./, (x) => x.toUpperCase()) + ' in one go! ';
  if (now.result) return finish();
  if (!you()) { say(did + 'The computer is thinking.'); return think(); }
  say(did + turnText());
  if (two() && $('turn').checked) { busy = true; draw(); wait(650, () => { busy = false; place(); draw(); }); }
}
function wait(ms, what) { clearTimeout(timer); timer = setTimeout(what, still() ? Math.min(ms, 350) : ms); }

/* The computer's move. It's saved the moment it's chosen, then shown one jump at a time. */

function think() {
  wait(king() ? 1300 : 750, () => {
    const m = R.choose(now.board, CREAM, game.level, chance, now.seen);
    busy = true;
    const kept = { ...game, moves: game.moves.concat([m]) };
    store(SAVE, JSON.stringify(kept));
    trail = [m[0]]; last = []; draw();
    const next = () => {
      const from = trail[trail.length - 1];
      trail.push(m[trail.length]);
      set(midway(), from, trail[trail.length - 1]); draw();
      if (trail.length < m.length) return wait(560, next);
      wait(300, () => { busy = false; commit(m); });
    };
    wait(380, next);
  });
}
const king = () => /king/.test(msg); // a little longer, to read the good news

/* The end */

function resultText() {
  const { winner, why } = now.result;
  if (!winner) return why === 'again' ? 'It’s a draw. The board has looked the same three times.' : 'It’s a draw. For 40 turns each there’s been no jump, and only kings have moved.';
  const loser = whose(-winner), them = !two() && winner === RED ? 'You' : whose(winner);
  return why === 'all' ? them + ' took every piece.' : loser + (loser === 'You' ? ' have' : ' has') + ' no move left, so ' + (them === 'You' ? 'you win' : them.replace(/^The/, 'the') + ' wins') + '.';
}
function finish() {
  const { winner } = now.result;
  say(resultText());
  $('end-title').textContent = !winner ? 'It’s a draw' : two() ? NAME[winner] + ' wins!' : winner === RED ? 'You won!' : 'The computer won this one';
  $('end-text').textContent = resultText() + (!two() && winner === CREAM ? ' You can take back your last move and try another way.' : '');
  $('back').hidden = winner !== CREAM || two();
  $('again').firstChild.textContent = 'Play again';
  $('again').lastChild.textContent = two() ? NAME[-game.first] + ' goes first this time' : game.first === RED ? 'The computer goes first this time' : 'You go first this time';
  wait(1000, () => { if (!document.querySelector('dialog[open]')) show('end'); });
}

/* Undo and Hint */

const yours = () => { let n = game.moves.length; if (two()) return n; const start = game.first === RED ? 0 : 1; return n <= start ? 0 : n; };
const canUndo = () => yours() > 0;
function undo() {
  if (trail.length > 1 && !busy) { const from = trail[trail.length - 1], to = trail[0]; clear(); at = to; set(now.board, from, to); return say('Back where it was. ' + turnText()); }
  if (!canUndo()) return;
  clearTimeout(timer); busy = false; clear();
  // Against the computer, back to your own last turn: its answer goes too, if it has given one.
  do { game.moves.pop(); now = R.replay(game.first, game.moves); } while (!you());
  const m = game.moves[game.moves.length - 1];
  last = m ? [m[0], m[m.length - 1]] : [];
  save(); set(now.board); place();
  say((two() ? 'Took back the last move. ' : 'Took back your last move. ') + turnText());
}
function hint() {
  if (!mine()) return;
  const all = options().filter((m) => trail.length < 2 || starts(m)), deep = trail.length > 1;
  const m = deep ? all[0] : R.choose(now.board, now.side, 'hard', () => 0.5, now.seen), n = R.takenBy(m).length;
  if (!deep) trail = [m[0]];
  glow = []; hintTo = m[trail.length]; at = hintTo;
  if (deep) return say('Keep jumping, to the yellow dot.');
  const after = R.play(now.board, m), back = R.movesOf(after, -now.side), safe = !back.length || !R.isJump(back[0]), end = m[m.length - 1];
  const them = two() ? NAME[-now.side] : 'the computer';
  if (all.length === 1) return say('This is the only move there is. Tap the yellow dot.');
  if (n > 1) return say('Jump with this one. It takes ' + many(n, 'piece') + '.');
  if (n) return say('I’d jump with this one' + (safe ? ', and ' + them + ' can’t jump back.' : '.'));
  if (after[end] !== now.board[m[0]]) return say('Move this one to the far side, and it’s a king.');
  say('I’d move this one to the yellow dot.' + (safe ? ' ' + them.replace(/^./, (x) => x.toUpperCase()) + ' can’t jump you after that.' : ''));
}

/* Dragging: pick a piece up and put it down on a yellow dot. A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
const under = (e) => {
  const r = board.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / size), y = Math.floor((e.clientY - r.top) / size);
  return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : spot(y * 8 + x);
};
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  const i = under(e);
  if (!mine() || i < 0) return;
  if (trail.length > 1 ? i === trail[trail.length - 1] : now.board[i] * now.side > 0) held = { i, x: e.clientX, y: e.clientY, pointer: e.pointerId, man: men.find((m) => m.sq === i) };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y, { man, i } = held;
  if (!dragged) {
    if (Math.hypot(dx, dy) < 8) return;
    dragged = true;
    if (trail.length < 2 && !pick(i)) { held = null; setTimeout(() => { dragged = false; }, 400); return; }
    man.el.classList.add('held');
  }
  man.el.style.transform = 'translate(' + ((spot(man.sq) & 7) * size + dx) + 'px,' + ((spot(man.sq) >> 3) * size + dy) + 'px)';
});
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { man } = held;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  man.el.classList.remove('held'); man.el.style.transform = '';
  const i = cancelled ? -1 : under(e);
  if (!mine()) return draw();
  if (landings().includes(i)) return hop(i);
  if (i !== man.sq && !cancelled) return say('It can’t go there. The yellow dots show where it can.');
  draw();
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));

/* Starting */

function begin(level, first) {
  clearTimeout(timer); busy = false; clear(); last = []; at = -1;
  game = { level, first, moves: [] };
  now = R.replay(first, []);
  save(); set(now.board); place();
  if (you()) say(two() ? NAME[first] + ' goes first. Tap a ' + NAME[first].toLowerCase() + ' piece to move it.' : 'You’re red. Tap one of your pieces to move it.');
  else { say('The computer goes first this time.'); think(); }
}
function resume() {
  try {
    const was = JSON.parse(load(SAVE)), state = (was.level === 'two' || R.LEVELS[was.level]) && Array.isArray(was.moves) && was.moves.length < 2000 && R.replay(was.first, was.moves);
    if (state) {
      game = { level: was.level, first: was.first, moves: was.moves }; now = state;
      const m = game.moves[game.moves.length - 1];
      last = m ? [m[0], m[m.length - 1]] : [];
      set(now.board); place();
      if (now.result) return finish();
      say('Here’s your game. ' + (you() ? turnText() : 'The computer is thinking.'));
      if (!you()) think();
      return;
    }
  } catch (e) { /* unreadable save: start a new game */ }
  begin('easy', RED);
}
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); begin(b.dataset.level, RED); }));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('again').addEventListener('click', () => { $('end').close(); begin(game.level, -game.first); });
$('other').addEventListener('click', () => { $('end').close(); $('clears').hidden = true; show('ask'); });
$('back').addEventListener('click', () => { $('end').close(); undo(); });
$('new').addEventListener('click', () => { $('clears').hidden = !game.moves.length || !!now.result; show('ask'); });
$('help-open').addEventListener('click', () => show('help'));
$('undo').addEventListener('click', undo);
$('hint').addEventListener('click', hint);
// The same switch is in the New and Help windows.
const turns = [$('turn'), $('turn2')];
turns.forEach((x) => { x.checked = load(TURN) === 'yes'; x.addEventListener('change', () => { turns.forEach((y) => { y.checked = x.checked; }); store(TURN, x.checked ? 'yes' : 'no'); if (!busy) { place(); draw(); } }); });

// A keyboard works too: arrows move between the dark squares, Space or Enter taps, H is a hint, U takes back.
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -2], arrowright: [0, 2] }[k];
  if (step) {
    e.preventDefault();
    if (cells.includes(document.activeElement)) {
      const s = spot(at), r = (s >> 3) + step[0]; let c = (s & 7) + step[1];
      if (step[0]) c += r % 2 ? -1 : 1; // the dark squares of the next row are one to the side
      if (r >= 0 && r < 8 && c >= 0 && c < 8) at = spot(r * 8 + c);
    }
    draw(); cells[at].focus();
  } else if (k === 'h') hint();
  else if (k === 'u') undo();
});

fit();
resume();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(main); else addEventListener('resize', fit);
})();
