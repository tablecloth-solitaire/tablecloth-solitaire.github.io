// Draws the puzzle and handles drags, taps and the buttons. The rules are in rules.js, the words in words.js.
(() => {
const R = Rules;
const KEY = 'tablecloth-word-search.';
const TOPICS = Object.keys(WORDS);
const $ = (id) => document.getElementById(id);
const board = $('board');
const NS = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let puzzle, found, msg, first, trail, hinted, fresh, focus, wonTimer, recent, pick;
let cells = [];

// Saved in this browser only, so a puzzle is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(KEY + key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(KEY + key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store('game.v1', JSON.stringify({ puzzle, found }));
const random = () => crypto.getRandomValues(new Uint32Array(1))[0];
const size = () => R.SIZES[puzzle.size];
const isWon = () => found.every(Boolean);

function show(p, f, text) {
  clearTimeout(wonTimer);
  puzzle = p; found = f; msg = text; first = null; trail = null; hinted = null; fresh = -1; focus = 0;
  lay(); draw(); save();
}
function begin(topic) {
  if (!topic) {
    const open = TOPICS.filter((t) => !recent.includes(t));
    topic = open[random() % open.length];
  }
  recent = [topic, ...recent.filter((t) => t !== topic)].slice(0, 12);
  store('recent', JSON.stringify(recent));
  const p = R.makePuzzle(topic, WORDS[topic].split(' '), pick, random);
  show(p, p.words.map(() => false), 'Drag across a word, or tap its ends.');
}
function resume() {
  try {
    const was = JSON.parse(load('game.v1'));
    if (was && R.isWhole(was.puzzle) && Array.isArray(was.found) && was.found.length === was.puzzle.words.length && !was.found.every(Boolean)) {
      return show(was.puzzle, was.found.map(Boolean), 'Welcome back. Here’s your puzzle.');
    }
  } catch (e) { /* unreadable save: start a new puzzle */ }
  begin();
}

// Builds the letters once for each puzzle. After that only the marks change.
function lay() {
  const { cols, rows, ways } = size();
  document.body.style.setProperty('--cols', cols);
  document.body.style.setProperty('--rows', rows);
  $('marks').setAttribute('viewBox', '0 0 ' + cols + ' ' + rows);
  $('paper').setAttribute('viewBox', '0 0 ' + (cols + 0.7) + ' ' + (rows + 0.7));
  $('paper').firstElementChild.setAttribute('d', scallops(cols + 0.7, rows + 0.7));
  cells.forEach((c) => c.remove());
  cells = Array.from(puzzle.grid, (letter, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = letter;
    b.setAttribute('aria-label', letter + ', row ' + (Math.floor(i / cols) + 1) + ', column ' + (i % cols + 1));
    b.tabIndex = i === focus ? 0 : -1;
    board.append(b);
    return b;
  });
  $('topic').textContent = puzzle.topic;
  $('ways').textContent = ways;
  $('list').replaceChildren(...puzzle.words.map((k) => {
    const li = document.createElement('li');
    li.textContent = k.w;
    return li;
  }));
  fit();
}
// The biggest squares that fit the room between the word list and the buttons.
function fit() {
  const mat = board.parentNode, { cols, rows } = size();
  const w = mat.parentNode.clientWidth, h = mat.parentNode.clientHeight;
  if (w && h) mat.style.setProperty('--cell', Math.min((w - 6) / (cols + 0.7), (h - 6) / (rows + 0.7), 76).toFixed(2) + 'px');
}
// The paper: a rectangle with a whole number of circles along each side, so none is ever cut off.
function scallops(w, h) {
  const r = 0.165;
  const dot = (x, y, q) => 'M' + (x - q) + ' ' + y + 'a' + q + ' ' + q + ' 0 1 1 ' + 2 * q + ' 0a' + q + ' ' + q + ' 0 1 1 ' + -2 * q + ' 0z';
  const nx = Math.round((w - 2 * r) / (2 * r)), ny = Math.round((h - 2 * r) / (2 * r));
  const sx = (w - 2 * r) / nx, sy = (h - 2 * r) / ny;
  let d = 'M' + r + ' ' + r + 'H' + (w - r) + 'V' + (h - r) + 'H' + r + 'z';
  for (let i = 0; i <= nx; i++) d += dot(r + i * sx, r, sx / 2) + dot(r + i * sx, h - r, sx / 2);
  for (let i = 1; i < ny; i++) d += dot(r, r + i * sy, sy / 2) + dot(w - r, r + i * sy, sy / 2);
  return d;
}
// A ring like one drawn with a pen, from one cell to another.
function ring(a, b, kind) {
  const { cols } = size();
  const x = a % cols, y = Math.floor(a / cols), dx = b % cols - x, dy = Math.floor(b / cols) - y;
  const r = dx && dy ? 0.35 : 0.41; // slimmer on a slant, to stay clear of the letters beside it
  const el = document.createElementNS(NS, 'rect');
  for (const [k, v] of Object.entries({ x: -r, y: -r, width: Math.hypot(dx, dy) + 2 * r, height: 2 * r, rx: r, pathLength: 1, class: kind,
    transform: 'translate(' + (x + 0.5) + ' ' + (y + 0.5) + ') rotate(' + Math.atan2(dy, dx) * 180 / Math.PI + ')' })) el.setAttribute(k, v);
  return el;
}
function draw() {
  const marks = [];
  puzzle.words.forEach((k, i) => { if (found[i]) marks.push(ring(k.a, k.b, i === fresh && !calm.matches ? 'found fresh' : 'found')); });
  if (hinted) {
    const k = puzzle.words[hinted.i];
    marks.push(ring(k.a, k.a, 'mark'));
    if (hinted.both) marks.push(ring(k.b, k.b, 'mark'));
  }
  if (first !== null) marks.push(ring(first, first, 'mark'));
  if (trail) marks.push(ring(trail.a, trail.b, 'trail'));
  $('marks').replaceChildren(...marks);
  cells.forEach((c, i) => c.setAttribute('aria-pressed', i === first));
  [...$('list').children].forEach((li, i) => {
    li.className = found[i] ? 'got' : hinted && hinted.i === i ? 'hint' : '';
    if (found[i]) li.setAttribute('aria-label', puzzle.words[i].w + ', found');
  });
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(text) { msg = text; draw(); }

// Rings the word between two cells, if there is one.
function tryLine(a, b) {
  const i = R.wordAt(puzzle, a, b);
  if (i < 0) return false;
  first = null; trail = null;
  if (found[i]) { say('You already found ' + puzzle.words[i].w + '.'); return true; }
  found[i] = true; fresh = i;
  if (hinted && hinted.i === i) hinted = null;
  const left = found.filter((f) => !f).length;
  save();
  say(left ? 'You found ' + puzzle.words[i].w + '. ' + left + ' to go.' : puzzle.words[i].w + '! That’s all of them.');
  if (!left) wonTimer = setTimeout(() => { if (isWon()) celebrate(); }, 1100);
  return true;
}
function celebrate() {
  if ($('won').open) return;
  $('won-text').textContent = 'You found all ' + puzzle.words.length + ' words. Nicely done.';
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  $('won').showModal();
}
function tap(i) {
  fresh = -1;
  if (first === i) { first = null; return say('Letter cleared.'); }
  if (first !== null && tryLine(first, i)) return;
  const miss = first !== null;
  first = i;
  say(miss ? 'No word there. Try from this letter.' : 'Now tap the word’s last letter.');
}
function hint() {
  if (isWon()) return say('You’ve found them all.');
  fresh = -1;
  if (hinted) hinted.both = true;
  else {
    const open = found.flatMap((f, i) => (f ? [] : [i]));
    hinted = { i: open[random() % open.length], both: false };
  }
  const w = puzzle.words[hinted.i].w;
  say(hinted.both ? w + ' is between the marks.' : w + ' starts at the mark.');
}

// Dragging. A press that ends on the same letter, or the one beside it, counts as a tap, so a shaky hand still works.
let held = null, lastUp = -1000;
function where(e) {
  const box = board.getBoundingClientRect();
  const { cols, rows } = size();
  return { x: (e.clientX - box.left) / box.width * cols, y: (e.clientY - box.top) / box.height * rows };
}
board.addEventListener('pointerdown', (e) => {
  if (e.button || e.isPrimary === false) return;
  const { cols, rows } = size();
  const p = where(e);
  if (p.x < 0 || p.y < 0 || p.x >= cols || p.y >= rows) return;
  const a = Math.floor(p.x) + Math.floor(p.y) * cols;
  held = { a, b: a, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const p = where(e);
  const b = R.aim(puzzle.size, held.a, p.x, p.y);
  if (b === held.b) return;
  held.b = b;
  fresh = -1;
  trail = b === held.a ? null : { a: held.a, b };
  draw();
});
addEventListener('pointerup', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const { a, b } = held;
  held = null; trail = null; lastUp = performance.now();
  if (R.line(size().cols, a, b).n < 2) return tap(a);
  first = null; fresh = -1;
  if (!tryLine(a, b)) say('That isn’t one of the words.');
});
addEventListener('pointercancel', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  held = null; trail = null;
  draw();
});
// The keyboard and screen readers send a click with no press before it.
board.addEventListener('click', (e) => {
  if (performance.now() - lastUp < 700) return;
  const i = cells.indexOf(e.target.closest('button'));
  if (i >= 0) tap(i);
});
board.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const i = cells.indexOf(e.target);
  if (!step || i < 0) return;
  e.preventDefault();
  const { cols, rows } = size();
  const x = i % cols + step[0], y = Math.floor(i / cols) + step[1];
  if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  cells[i].tabIndex = -1;
  focus = x + y * cols;
  cells[focus].tabIndex = 0;
  cells[focus].focus();
});

// Choosing the next puzzle
function choose() {
  $('keep').hidden = isWon();
  document.querySelectorAll('input[name=size]').forEach((r) => { r.checked = r.value === pick; });
  $('choose').showModal();
}
function start(topic) {
  $('choose').close();
  $('won').close();
  begin(topic);
}
document.querySelectorAll('input[name=size]').forEach((r) => r.addEventListener('change', () => { pick = r.value; store('size', pick); }));
$('topics').append(...TOPICS.map((t) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'plain'; b.textContent = t;
  b.addEventListener('click', () => start(t));
  return b;
}));
$('hint').addEventListener('click', hint);
$('new').addEventListener('click', choose);
$('surprise').addEventListener('click', () => start());
$('next').addEventListener('click', () => start());
$('pick').addEventListener('click', () => { $('won').close(); choose(); });
$('help-open').addEventListener('click', () => $('help').showModal());
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

pick = load('size');
if (!Object.hasOwn(R.SIZES, pick)) pick = 'easy';
try { recent = JSON.parse(load('recent')); } catch (e) { recent = null; }
recent = Array.isArray(recent) ? recent.filter((t) => TOPICS.includes(t)).slice(0, 12) : [];
resume();
if (window.ResizeObserver) new ResizeObserver(fit).observe(board.parentNode.parentNode);
else addEventListener('resize', fit);
})();
