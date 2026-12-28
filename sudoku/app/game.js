// Draws the puzzle and handles taps, keys and the buttons. The rules are in rules.js.
(() => {
const R = Rules;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-sudoku.game.v1';
const CHECK = 'tablecloth-sudoku.showWrong';
const $ = (id) => document.getElementById(id);
const board = $('board');
const START = 'Tap an empty square, then a number.';
const random = () => crypto.getRandomValues(new Uint32Array(1))[0];

let puzzle, now, notes, past; // the game itself
let picked, marked, noting, msg, fresh; // what's showing

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store(SAVE, JSON.stringify({ puzzle, now, notes, past: past.slice(-200) }));

const checking = () => $('check').checked;
const isGiven = (i) => puzzle.start[i] > 0;
const isWrong = (i) => now[i] > 0 && now[i] !== puzzle.answer[i];
const isWon = () => now.every((n, i) => n === puzzle.answer[i]);

function begin(p, text) {
  puzzle = p; now = p.start.slice(); notes = Array(81).fill(0); past = [];
  picked = -1; marked = []; noting = false; msg = text; fresh = -1;
  board.classList.remove('done');
}
function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    const grid = (g, top) => Array.isArray(g) && g.length === 81 && g.every((n) => Number.isInteger(n) && n >= 0 && n <= top);
    if (was && R.isWhole(was.puzzle) && grid(was.now, 9) && grid(was.notes, 511) && was.puzzle.start.every((n, i) => !n || n === was.now[i])) {
      begin(was.puzzle, 'Here’s your puzzle, where you left it.');
      now = was.now; notes = was.notes;
      past = Array.isArray(was.past) ? was.past.filter((p) => p && grid(p.now, 9) && grid(p.notes, 511)) : [];
      if (!isWon()) return;
    }
  } catch (e) { /* unreadable save: start a new puzzle */ }
  begin(R.makePuzzle('easy', random), START);
}

const cells = Array.from({ length: 81 }, (_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.setProperty('--k', R.rowOf(i) + R.colOf(i));
  b.addEventListener('click', () => pick(i));
  board.append(b);
  return b;
});
const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'n'; b.textContent = n;
  b.addEventListener('click', () => put(n));
  $('erase').before(b);
  return b;
});

function describe(i) {
  const what = now[i] ? now[i] + (isGiven(i) ? ', came with the puzzle' : checking() && isWrong(i) ? ', not right' : '')
    : notes[i] ? 'notes ' + R.numbers(notes[i]).join(', ') : 'empty';
  return 'Row ' + (R.rowOf(i) + 1) + ', column ' + (R.colOf(i) + 1) + ': ' + what;
}
function draw() {
  const same = picked >= 0 ? now[picked] : 0;
  cells.forEach((b, i) => {
    const r = R.rowOf(i);
    const wrong = isWrong(i) && (checking() || marked.includes(i));
    b.className = [
      R.boxOf(i) % 2 ? '' : 'tint', r === 2 || r === 5 ? 'over' : '', r === 8 ? 'last' : '',
      isGiven(i) ? 'given' : '',
      picked >= 0 && R.peers[picked].includes(i) ? 'near' : '',
      same && now[i] === same ? 'same' : '',
      marked.includes(i) && i !== picked ? 'mark' : '',
      wrong ? 'wrong' : '', i === picked ? 'picked' : '',
    ].filter(Boolean).join(' ');
    b.tabIndex = i === (picked < 0 ? 0 : picked) ? 0 : -1;
    b.setAttribute('aria-label', describe(i));
    b.setAttribute('aria-pressed', i === picked);
    b.innerHTML = now[i] ? '<span' + (i === fresh ? ' class="new"' : '') + '>' + now[i] + '</span>'
      : notes[i] ? '<span class="notes">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<i>' + (notes[i] & R.bit(n) ? n : '') + '</i>').join('') + '</span>' : '';
  });
  keys.forEach((b, k) => {
    const all = isUsedUp(k + 1);
    b.setAttribute('aria-disabled', all);
    b.setAttribute('aria-label', all ? k + 1 + ', all nine are in' : (noting ? 'Note ' : '') + (k + 1));
  });
  $('pad').classList.toggle('noting', noting);
  $('notes').setAttribute('aria-pressed', noting);
  $('notes').textContent = noting ? 'Notes on' : 'Notes';
  $('level').textContent = R.LEVELS[puzzle.level].name;
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
  fresh = -1;
}
// Only while wrong numbers are being shown, or it would give away that one of the nine is wrong.
const isUsedUp = (n) => checking() && now.filter((x, i) => x === n && !isWrong(i)).length >= 9;

function say(text) { msg = text; draw(); }
function pick(i) {
  picked = i; marked = [];
  say(notes[i] && !now[i] ? 'Notes here: ' + R.numbers(notes[i]).join(', ') + '.' : isGiven(i) || now[i] ? '' : noting ? 'Tap numbers to note them here.' : 'Now tap a number.');
}
function keep() { past.push({ now: now.slice(), notes: notes.slice() }); marked = []; }

function put(n) {
  const i = picked;
  if (isWon()) return;
  if (i < 0) return say('Tap an empty square first.');
  if (isGiven(i)) return say('That number came with the puzzle, so it stays.');
  if (noting) {
    if (now[i]) return say('Erase the number first, then add notes.');
    keep();
    notes[i] ^= R.bit(n);
    say(notes[i] ? 'Notes here: ' + R.numbers(notes[i]).join(', ') + '.' : 'No notes here now.');
    return save();
  }
  if (now[i] === n) return say('It’s already a ' + n + '.');
  if (isUsedUp(n)) return say('All nine ' + n + 's are in already.');
  keep();
  now[i] = n; notes[i] = 0; fresh = i;
  if (!checking() || !isWrong(i)) for (const j of R.peers[i]) notes[j] &= ~R.bit(n);
  save();
  if (isWon()) return win();
  if (checking() && isWrong(i)) say('That ' + n + ' isn’t right. Try another number.');
  else if (!now.includes(0)) say('Every square is full, but something isn’t right. Tap Hint to see where.');
  else say(isUsedUp(n) ? 'That’s all nine ' + n + 's.' : '');
}
function erase() {
  const i = picked;
  if (isWon()) return;
  if (i < 0) return say('Tap the square you want to erase.');
  if (isGiven(i)) return say('That number came with the puzzle, so it stays.');
  if (!now[i] && !notes[i]) return say('This square is already empty.');
  keep();
  now[i] = 0; notes[i] = 0;
  say('Erased. Now tap a number.');
  save();
}
function undo() {
  if (isWon()) return;
  if (!past.length) return say('There’s nothing to undo.');
  const was = past.pop();
  const changed = now.findIndex((n, i) => n !== was.now[i]);
  const noted = notes.findIndex((n, i) => n !== was.notes[i]);
  now = was.now; notes = was.notes; marked = [];
  picked = changed >= 0 ? changed : noted;
  say('Took back your last change.');
  save();
}

// Hint: first point out a wrong number, then the easiest square to work out, with the reason.
function hint() {
  if (isWon()) return;
  const bad = isWrong(picked) ? picked : now.findIndex((n, i) => isWrong(i));
  if (bad >= 0) {
    picked = bad; marked = [bad];
    return say('This ' + now[bad] + ' isn’t right. Tap Erase and try again.');
  }
  const h = R.nextStep(now, picked >= 0 ? picked : undefined);
  picked = h.i; marked = h.cells || []; noting = false;
  const list = h.nums && (h.nums.length > 1 ? h.nums.slice(0, -1).join(', ') + ' and ' + h.nums[h.nums.length - 1] : '');
  const many = marked.length === 2 ? 'two' : 'three';
  say({
    last: 'This is the last empty square in its ' + h.unit + '. It’s ' + h.n + '.',
    place: 'This is the only place left for a ' + h.n + ' in this ' + h.unit + '.',
    fits: 'Every other number is ruled out here. It’s ' + h.n + '.',
    pair: h.nums && h.nums.includes(h.n) ? 'The striped squares rule out the other places for a ' + h.n + ', so it goes here.'
      : h.nums && h.nums.length > 1 ? 'The ' + many + ' striped squares take ' + list + ', so this one is ' + h.n + '.'
      : 'One of the striped squares has to be ' + (h.nums || [])[0] + ', so this one is ' + h.n + '.',
    steps: 'This one takes several steps to work out. It’s ' + h.n + '.',
  }[h.why]);
}

function win() {
  picked = -1;
  say('Every number is in its place.');
  board.classList.add('done');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const p = puzzle;
  setTimeout(() => { if (puzzle === p && isWon()) $('won').showModal(); }, still ? 0 : 1300);
}

document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
  b.closest('dialog').close();
  begin(R.makePuzzle(b.dataset.level, random), START);
  draw();
  save();
}));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('new').addEventListener('click', () => { $('clears').hidden = !past.length || isWon(); $('ask').showModal(); });
$('help-open').addEventListener('click', () => $('help').showModal());
$('erase').addEventListener('click', erase);
$('undo').addEventListener('click', undo);
$('hint').addEventListener('click', hint);
$('notes').addEventListener('click', () => {
  noting = !noting;
  say(noting ? 'Notes are small reminders. Tap Notes again to go back.' : 'Notes are off. Numbers go in big again.');
});
$('check').checked = load(CHECK) !== 'no';
$('check').addEventListener('change', () => { store(CHECK, checking() ? 'yes' : 'no'); marked = []; draw(); });

// A keyboard works too: arrows, numbers, Backspace, N for notes, H for a hint and Ctrl+Z.
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.altKey) return;
  if (e.ctrlKey || e.metaKey) { if (e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } return; }
  const step = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (step) {
    e.preventDefault();
    const at = picked < 0 ? 40 : picked;
    const edge = { ArrowUp: R.rowOf(at) === 0, ArrowDown: R.rowOf(at) === 8, ArrowLeft: R.colOf(at) === 0, ArrowRight: R.colOf(at) === 8 }[e.key];
    pick(picked < 0 || edge ? at : at + step);
    cells[picked].focus();
  } else if (/^[1-9]$/.test(e.key)) put(Number(e.key));
  else if (['Backspace', 'Delete', '0'].includes(e.key)) { e.preventDefault(); erase(); }
  else if (e.key.toLowerCase() === 'n') $('notes').click();
  else if (e.key.toLowerCase() === 'h') hint();
});

resume();
draw();
save();
})();
