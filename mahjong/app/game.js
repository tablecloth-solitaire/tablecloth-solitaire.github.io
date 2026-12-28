// Draws the tiles and handles taps, keys and the buttons. The rules are in rules.js, the pictures in faces.js.
(() => {
const R = Rules;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-mahjong.game.v1';
const LAST = 'tablecloth-mahjong.shapes';
const SET = 'tablecloth-mahjong.tiles';
const DIM = 'tablecloth-mahjong.gray';
const TW = 40, TH = 50, UP = 5; // a tile's face, and how thick it is
const $ = (id) => document.getElementById(id);
const board = $('board'), main = $('table');
const START = 'Tap two matching tiles to take them away. Gray ones can’t move yet.';
const random = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };

let level, tiles, near, on, kind;   // the deal: where each tile lies, what blocks it, whether it's still there, its picture
let past, plan;                     // what you've done, and one way to clear the rest, when it's known
let first;                          // the pictures as they were dealt
let cells, picked, hinted, why, msg, at, box, shadows; // what's showing
let set = load(SET) === 'classic' ? 'classic' : 'pictures';

const bits = (list) => list.map((x) => (x ? 1 : 0)).join('');
const unbits = (s) => [...s].map((x) => x === '1');
const save = () => store(SAVE, JSON.stringify({ level, tiles: tiles.map((t) => [t.x, t.y, t.z]), first, on: bits(on), kind, past, plan }));
const count = () => on.filter(Boolean).length;
const name = (i) => Faces[set][kind[i]][0];

// Pictures that are easy to mix up. The smaller levels don't use two of them together.
const alike = (a, b) => (set === 'classic' ? a < 27 && b < 27 && Math.floor(a / 9) === Math.floor(b / 9) && Math.abs(a - b) < 2 : Faces.groups.some((g) => g.includes(a) && g.includes(b)));

function begin(l) {
  const n = R.SHAPES[l].length;
  let was = {};
  try { was = JSON.parse(load(LAST)) || {}; } catch (e) { /* unreadable: any shape will do */ }
  // Never the same shape twice running. The first one on each level is the plainest.
  const shape = Number.isInteger(was[l]) ? (was[l] + 1 + random(n - 1)) % n : 0;
  store(LAST, JSON.stringify({ ...was, [l]: shape }));
  const d = R.deal(l, shape, alike, random);
  level = l; tiles = d.tiles; near = R.study(tiles); on = tiles.map(() => true);
  kind = tiles.map((t) => t.k); first = kind.slice(); past = []; plan = d.plan;
  clear(); build(); say(START); save();
}
function resume() {
  try {
    const was = JSON.parse(load(SAVE)), n = was.tiles.length;
    const whole = (k) => Array.isArray(k) && k.length === n && k.every((x) => Number.isInteger(x) && x >= 0 && x < 36);
    const even = (o, k) => { const c = {}; o.forEach((x, i) => { if (x) c[k[i]] = (c[k[i]] || 0) + 1; }); return Object.values(c).every((x) => x % 2 === 0); };
    const flags = (s) => typeof s === 'string' && s.length === n && /^[01]+$/.test(s);
    const step = (p) => Array.isArray(p) && p.length === 2 && (p.every((i) => Number.isInteger(i) && i >= 0 && i < n) || (flags(p[0]) && whole(p[1])));
    if (R.LEVELS[was.level] && n === R.LEVELS[was.level].tiles && was.tiles.every((t) => t.length === 3 && t.every((v) => typeof v === 'number' && v >= 0 && v < 9)) && whole(was.kind) && whole(was.first) && flags(was.on) && even(unbits(was.on), was.kind) && /1/.test(was.on)) {
      level = was.level; tiles = was.tiles.map(([x, y, z]) => ({ x, y, z })); near = R.study(tiles);
      on = unbits(was.on); kind = was.kind; first = was.first;
      past = Array.isArray(was.past) && was.past.every(step) ? was.past : [];
      plan = Array.isArray(was.plan) && was.plan.every((p) => Array.isArray(p) && p.length === 2 && p.every((i) => Number.isInteger(i) && i >= 0 && i < n)) ? was.plan : [];
      clear(); build(); say('Here’s your game, where you left it.');
      return;
    }
  } catch (e) { /* unreadable save: start a new game */ }
  begin('easy');
}
const clear = () => { picked = -1; hinted = []; why = []; };

// One tile: the thick wooden back, the face and its picture.
const back = 'M3.5 0H36.5L45 8.5V51.5Q45 55 41.5 55H8.5L0 46.5V3.5Q0 0 3.5 0Z';
const svg = (inside) => `<svg viewBox="0 0 45 55" aria-hidden="true"><path class="side" d="${back}"/><path class="under" d="M1 47.5L3.500 50H36.500Q40 50 40 46.500L45 51.5Q45 55 41.500 55H8.500Z"/><rect class="face" x=".5" y=".5" width="39" height="49" rx="3.500"/>${inside}</svg>`;
const picture = (k, s = set) => `<g class="pic" transform="translate(2.6 3.25) scale(.87)">${Faces[s][k][1]}</g>`;

function build() {
  const px = tiles.map((t) => [t.x * TW - t.z * UP, t.y * TH - t.z * UP]);
  const x0 = Math.min(...px.map((p) => p[0])), y0 = Math.min(...px.map((p) => p[1]));
  box = { w: Math.max(...px.map((p) => p[0])) - x0 + TW + UP, h: Math.max(...px.map((p) => p[1])) - y0 + TH + UP };
  board.textContent = ''; shadows = [];
  cells = tiles.map((t, i) => {
    // Each layer throws a shadow on the ones below it, so that you can see which tiles are higher.
    if (!shadows[t.z]) {
      const s = document.createElement('div');
      s.className = 'shadow'; s.innerHTML = `<svg viewBox="${x0} ${y0} ${box.w} ${box.h}" aria-hidden="true"><path/></svg>`;
      board.append(s); shadows[t.z] = s.querySelector('path');
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.style.left = `calc(var(--u)*${px[i][0] - x0})`;
    b.style.top = `calc(var(--u)*${px[i][1] - y0})`;
    b.addEventListener('click', () => tap(i));
    b.dataset.z = Math.min(t.z, 3);
    board.append(b);
    return b;
  });
  at = -1;
  fit();
}
// The tiles are made as big as the space between the top and the buttons allows. Measured here, because browsers differ.
function fit() {
  if (!box) return;
  const w = main.clientWidth - 8, h = main.clientHeight - 8;
  const u = Math.max(.7, Math.min(w > 0 ? w / box.w : 1, h > 0 ? h / box.h : 1, 2.3));
  board.style.setProperty('--u', u.toFixed(3) + 'px');
  board.style.width = (box.w * u).toFixed(1) + 'px';
  board.style.height = (box.h * u).toFixed(1) + 'px';
}

function draw() {
  const free = tiles.map((_, i) => R.isFree(near, on, i));
  if (at < 0 || !free[at]) at = free.indexOf(true);
  cells.forEach((b, i) => {
    const look = set + kind[i];
    if (b.dataset.look !== look) { b.innerHTML = svg(picture(kind[i])); b.dataset.look = look; }
    b.className = [!on[i] ? 'gone' : free[i] ? 'free' : 'shut', i === picked ? 'picked' : '', hinted.includes(i) ? 'hinted' : '', why.includes(i) ? 'why' : ''].filter(Boolean).join(' ');
    b.tabIndex = i === at ? 0 : -1;
    b.setAttribute('aria-hidden', !on[i]);
    b.setAttribute('aria-pressed', i === picked);
    b.setAttribute('aria-label', name(i) + (free[i] ? '' : ', can’t move yet'));
  });
  shadows.forEach((p, z) => p.setAttribute('d', tiles.map((t, i) => (on[i] && t.z === z && i !== picked ? `M${t.x * TW - z * UP - 2.5} ${t.y * TH - z * UP - 2.5}h${TW + 5}l6 6v${TH + 5}h-${TW + 5}l-6 -6Z` : '')).join('')));
  $('level').textContent = R.LEVELS[level].name + ': ' + count() + ' tiles left';
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(text) { msg = text; draw(); }

// Three alike make one pair, not three: this counts what you could take away right now.
const canGo = () => {
  const c = {}; for (const i of R.freeOnes(near, on)) c[kind[i]] = (c[kind[i]] || 0) + 1;
  const n = Object.values(c).reduce((sum, x) => sum + (x >> 1), 0);
  return n === 1 ? 'Only one pair can go now.' : n + ' pairs can go now.';
};

function tap(i) {
  if (!on[i]) return;
  hinted = []; why = [];
  if (!R.isFree(near, on, i)) {
    picked = -1;
    const over = near[i].over.filter((j) => on[j]);
    why = over.length ? over : [...near[i].left, ...near[i].right].filter((j) => on[j]);
    return say(over.length ? 'That one can’t move yet. The striped tile' + (over.length > 1 ? 's are' : ' is') + ' on top of it.' : 'That one can’t move yet. It needs an open side, left or right.');
  }
  at = i;
  if (picked === i) { picked = -1; return say(canGo()); }
  if (picked >= 0 && kind[picked] === kind[i]) return take(picked, i);
  picked = i;
  say(name(i) + '. Now tap another one like it.');
}
function take(a, b) {
  on[a] = on[b] = false; past.push([a, b]); clear();
  save();
  if (!count()) return win();
  say(canGo());
  if (!R.pairs(near, on, kind).length) stuck();
}
function later(ms, what) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, was = past.length, t = tiles;
  setTimeout(() => { if (tiles === t && past.length === was && !document.querySelector('dialog[open]')) what(); }, still ? 0 : ms);
}
function win() {
  say('You cleared the table!');
  later(700, () => $('won').showModal());
}
function stuck() {
  say('No two bright tiles match now. Tap Shuffle, or Undo to try another way.');
  $('left').textContent = 'There are ' + count() + ' tiles left and no two bright ones match. It happens to everybody.';
  later(700, () => $('stuck').showModal());
}

function takeBack() {
  const [a, b] = past.pop();
  if (typeof a === 'string') { on = unbits(a); kind = b.slice(); } else on[a] = on[b] = true;
}
function undo() {
  if (!past.length) return say('There’s nothing to undo.');
  if (!count()) return;
  const shuffled = typeof past[past.length - 1][0] === 'string';
  clear(); takeBack();
  say(shuffled ? 'The tiles are back the way they were before the shuffle.' : 'Put that pair back.');
  save();
}
function shuffle() {
  if (!count()) return;
  const d = R.shuffle(tiles, on, kind, random);
  if (!d) return say('These can’t be shuffled. Tap Undo to try another way.');
  past.push([bits(on), kind.slice()]);
  on = d.on; kind = d.kind; plan = d.plan; clear();
  say('Shuffled. You can clear the table from here.');
  board.classList.remove('mixed'); void board.offsetWidth; board.classList.add('mixed');
  save();
}

// The known way to clear the table still holds if its pairs that are left are exactly the tiles that are left, in an order that works.
function follow() {
  const rest = plan.filter(([a, b]) => on[a] && on[b]), o = on.slice();
  if (rest.length * 2 !== count()) return null;
  for (const [a, b] of rest) { if (kind[a] !== kind[b] || !R.isFree(near, o, a) || !R.isFree(near, o, b)) return null; o[a] = o[b] = false; }
  return rest;
}
const wayOut = () => follow() || R.solve(near, on, kind, random, 60) || null;

function hint() {
  if (!count()) return;
  const all = R.pairs(near, on, kind);
  clear();
  if (!all.length) return stuck();
  const way = wayOut();
  if (way) { plan = way; save(); }
  hinted = way ? way[0].slice() : all[0];
  at = hinted[0];
  say(way ? 'These two match: ' + name(at).toLowerCase() + '.' : 'These two match, but I can’t find a way to clear the whole table from here. Shuffle fixes that.');
}
// Back to the last moment when the table could still be cleared. Halving the gap each time keeps it quick.
// The moment after a deal or a shuffle always can be.
function rewind() {
  clear();
  let start = past.length;
  while (start > 0 && typeof past[start - 1][0] !== 'string') start--;
  const pairs = past.slice(start), end = on.slice();
  const back = (n) => { on = end.slice(); for (const [a, b] of pairs.slice(n)) on[a] = on[b] = true; };
  let good = 0, bad = pairs.length, way = null;
  while (bad - good > 1) {
    const mid = (good + bad) >> 1;
    back(mid);
    const w = wayOut();
    if (w) { good = mid; way = w; } else bad = mid;
  }
  back(good);
  if (way) plan = way;
  const n = pairs.length - good;
  past.length = start + good;
  say('Put ' + (n === 1 ? 'one pair' : n + ' pairs') + ' back. You can clear the table from here.');
  save();
}

document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); begin(b.dataset.level); }));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('new').addEventListener('click', () => { const busy = past.length > 0 && count() > 0; $('clears').hidden = !busy; $('over').hidden = !past.length; $('ask').showModal(); });
$('over').addEventListener('click', () => {
  $('ask').close(); clear();
  on = tiles.map(() => true); kind = first.slice(); past = []; plan = [];
  say('Same tiles, from the start.'); save();
});
$('help-open').addEventListener('click', () => $('help').showModal());
$('undo').addEventListener('click', undo);
$('hint').addEventListener('click', hint);
$('mix').addEventListener('click', shuffle);
$('mix2').addEventListener('click', () => { $('stuck').close(); shuffle(); });
$('back').addEventListener('click', () => { $('stuck').close(); rewind(); });

// Two sets of tiles to choose from, in the New and Help windows. Changing them keeps your game.
const SETS = [['pictures', 'Kitchen pictures', [0, 14, 26]], ['classic', 'Classic mahjong', [2, 13, 31]]];
document.querySelectorAll('.sets').forEach((el) => {
  for (const [id, label, show] of SETS) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.set = id;
    b.innerHTML = '<span>' + show.map((k) => svg(picture(k, id))).join('') + '</span>' + label;
    b.addEventListener('click', () => { set = id; store(SET, id); mark(); draw(); });
    el.append(b);
  }
});
const mark = () => document.querySelectorAll('[data-set]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.set === set));
mark();
$('dim').checked = load(DIM) !== 'no';
const dim = () => document.body.classList.toggle('dim', $('dim').checked);
$('dim').addEventListener('change', () => { store(DIM, $('dim').checked ? 'yes' : 'no'); dim(); });
dim();

// A keyboard works too: arrows move between the tiles that can go, Space or Enter picks one, H is a hint, U takes back.
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
  if (step && at >= 0) {
    e.preventDefault();
    if (cells.includes(document.activeElement)) {
      let best = -1, score = Infinity;
      for (const i of R.freeOnes(near, on)) {
        const dx = tiles[i].x - tiles[at].x, dy = tiles[i].y - tiles[at].y, along = dx * step[0] + dy * step[1], off = Math.abs(dx * step[1]) + Math.abs(dy * step[0]);
        if (along > 0 && along + off * 3 < score) { score = along + off * 3; best = i; }
      }
      if (best >= 0) at = best;
    }
    draw(); cells[at].focus();
  } else if (k === 'h') hint();
  else if (k === 'u') undo();
});

resume();
fit();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(main); else addEventListener('resize', fit);
save();
})();
