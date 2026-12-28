// Draws the board and handles taps, drags, keys and the buttons. The rules are in rules.js, the ready-made boards in boards.js.
(() => {
const R = Rules;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-cats.game.v1';
const SEEN = 'tablecloth-cats.seen.v1';
const CHECK = 'tablecloth-cats.showWrong';
const AUTO = 'tablecloth-cats.markForMe'; // starts off, because finding the X's yourself is part of the puzzle
// Patch colors, and which pairs look alike (3 to anyone, 1 or 2 to color-blind eyes). build/colors.py works NEAR out.
const COLORS = ['#FFD84D', '#8CC8F2', '#FF9C8F', '#A5D67C', '#C9AEF2', '#FFF6E0', '#F2A03D', '#62C4B4', '#BCC3C9'];
const NEAR = [[0,0,0,1,0,0,0,0,0],[0,0,0,1,2,0,0,1,3],[0,0,0,2,0,0,2,1,1],[1,1,2,0,1,0,1,0,2],[0,2,0,1,0,0,0,0,2],[0,0,0,0,0,0,0,0,0],[0,0,2,1,0,0,0,0,0],[0,1,1,0,0,0,0,0,2],[0,3,1,2,2,0,0,2,0]];
const CAT = '<svg class="cat" viewBox="0 0 40 40" aria-hidden="true"><g class="edge"><path d="M4 28C4 19 12 12.5 22 12.5C32 12.5 38 19 38 26C38 32.5 33 35.5 27 35.5H12C7 35.5 4 32.5 4 28Z"/><path d="M4.2 22L3.8 7.6L11 13.6H14L21.2 7.6L20.8 22C22 28 18 32 12.5 32C7 32 3 28 4.2 22Z"/></g><path class="body" d="M4 28C4 19 12 12.5 22 12.5C32 12.5 38 19 38 26C38 32.5 33 35.5 27 35.5H12C7 35.5 4 32.5 4 28Z"/><path class="stripe" d="M25 14.5Q24.4 17.5 25.4 20.5M29.8 16.2Q28.6 19.4 29.2 22.8M34 20Q32.4 22.4 32.4 25.2"/><path class="line" d="M35 25C35 30.5 31 31.5 26 31.5H17"/><path class="body face" d="M4.2 22L3.8 7.6L11 13.6H14L21.2 7.6L20.8 22C22 28 18 32 12.5 32C7 32 3 28 4.2 22Z"/><path class="line" d="M6.8 21.8Q8.6 24 10.4 21.8M14.6 21.8Q16.4 24 18.2 21.8"/><path class="stripe" d="M11 15.6V18.2M14 15.6V18.2"/><path class="nose" d="M11 25H14L12.5 26.8Z"/></svg>';
const CROSS = '<svg class="cross" viewBox="0 0 40 40" aria-hidden="true"><path d="M13 13L27 27M27 13L13 27"/></svg>';
const $ = (id) => document.getElementById(id);
const board = $('board');
const HOW = 'Tap for an X. Double tap for a cat.';
const START = 'One cat in every row, every column and every patch, and no two touching. ' + HOW;
const random = () => crypto.getRandomValues(new Uint32Array(1))[0];
const WORDS = { 2: 'two', 3: 'three' };

let puzzle, study, cells, cloth; // the board and its squares
let cats, crosses, past;         // what you've put on it
let at, marked, target, circled, catting, msg, fresh; // what's showing
let stroke = null, lifted = 0;

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store(SAVE, JSON.stringify({ puzzle, cats, crosses, past: past.slice(-200) }));

const checking = () => $('check').checked;
const isRight = (i) => puzzle.answer[Math.floor(i / puzzle.n)] === i % puzzle.n;
const isWrong = (i) => cats.includes(i) && !isRight(i);
const isWon = () => cats.length === puzzle.n && cats.every(isRight);
const without = (list, i) => list.filter((x) => x !== i);
// Squares ruled out by the cats on the board. A cat that's shown as wrong rules nothing out.
function ruledOut() {
  const out = new Set();
  for (const p of cats) if (!checking() || isRight(p)) for (const j of study.hits[p]) out.add(j);
  return out;
}
const autoCrossed = () => ($('auto').checked ? ruledOut() : new Set());

// Every board of a level comes up once before any comes round again.
function choose(level) {
  const all = BOARDS[level].split(' ');
  let seen = {};
  try { seen = JSON.parse(load(SEEN)) || {}; } catch (e) { /* unreadable: start counting again */ }
  let been = Array.isArray(seen[level]) ? seen[level].filter((k) => Number.isInteger(k) && k >= 0 && k < all.length) : [];
  if (been.length >= all.length) been = been.slice(-1);
  const rest = R.range(all.length).filter((k) => !been.includes(k));
  const k = rest[random() % rest.length];
  store(SEEN, JSON.stringify({ ...seen, [level]: [...been, k] }));
  return R.makePuzzle(level, all[k], NEAR, random);
}

function begin(p, text) {
  puzzle = p; study = R.study(p.n, p.patch); cats = []; crosses = []; past = [];
  at = 0; catting = false; last = null; stroke = null; fresh = -1; msg = text; clear();
  build();
}
const clear = () => { marked = []; circled = []; target = -1; };
function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    const good = (x, n) => x && ['cats', 'crosses'].every((k) => Array.isArray(x[k]) && new Set(x[k]).size === x[k].length && x[k].every((i) => Number.isInteger(i) && i >= 0 && i < n * n));
    const legal = (x) => x.cats.every((i) => !x.crosses.includes(i) && x.cats.every((j) => !R.clash(was.puzzle.n, was.puzzle.patch, i, j)));
    if (was && R.isWhole(was.puzzle) && good(was, was.puzzle.n) && legal(was)) {
      begin(was.puzzle, 'Here’s your puzzle, where you left it.');
      cats = was.cats; crosses = was.crosses;
      past = Array.isArray(was.past) ? was.past.filter((x) => good(x, puzzle.n) && legal(x)) : [];
      if (!isWon()) return;
    }
  } catch (e) { /* unreadable save: start a new puzzle */ }
  begin(choose('easy'), START);
}

// The cloth: colored patches, thin lines between squares, thick seams around patches and a line of stitching inside each one.
// It's one drawing, so there are no gaps between squares.
function picture(n, patch, colors) {
  const S = 40, IN = 5.5, same = (r, c, p) => r >= 0 && c >= 0 && r < n && c < n && patch[r * n + c] === p;
  let fill = '', thin = '', seam = '', thread = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const p = patch[r * n + c], x = c * S, y = r * S;
    fill += `<rect x="${x}" y="${y}" width="${S + (c < n - 1 ? 1 : 0)}" height="${S + (r < n - 1 ? 1 : 0)}" fill="${COLORS[colors[p]]}"/>`;
    const up = !same(r - 1, c, p), down = !same(r + 1, c, p), left = !same(r, c - 1, p), right = !same(r, c + 1, p);
    if (c < n - 1) { const d = `M${x + S} ${y}v${S}`; if (right) seam += d; else thin += d; }
    if (r < n - 1) { const d = `M${x} ${y + S}h${S}`; if (down) seam += d; else thin += d; }
    // Where the patch turns an inside corner, the stitching runs on a little to meet round it.
    const from = (side, corner) => (side ? IN : corner ? 0 : -IN);
    if (up) thread += `M${x + from(left, !same(r - 1, c - 1, p))} ${y + IN}H${x + S - from(right, !same(r - 1, c + 1, p))}`;
    if (down) thread += `M${x + from(left, !same(r + 1, c - 1, p))} ${y + S - IN}H${x + S - from(right, !same(r + 1, c + 1, p))}`;
    if (left) thread += `M${x + IN} ${y + from(up, !same(r - 1, c - 1, p))}V${y + S - from(down, !same(r + 1, c - 1, p))}`;
    if (right) thread += `M${x + S - IN} ${y + from(up, !same(r - 1, c + 1, p))}V${y + S - from(down, !same(r + 1, c + 1, p))}`;
  }
  return `<svg class="cloth-art" viewBox="0 0 ${n * S} ${n * S}" aria-hidden="true">${fill}<path class="thread" d="${thread}"/><path class="thin" d="${thin}"/><path class="seam" d="${seam}"/></svg>`;
}
function build() {
  board.classList.remove('done');
  board.style.setProperty('--n', puzzle.n);
  board.innerHTML = picture(puzzle.n, puzzle.patch, puzzle.colors);
  cells = study.all.map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.setProperty('--k', Math.floor(i / puzzle.n) + i % puzzle.n);
    b.addEventListener('click', (e) => {
      const after = lifted && now(e) - lifted < 500; // the click that comes with a lift
      lifted = 0;
      if (!after) tap(i, now(e));
    });
    board.append(b);
    return b;
  });
}

function draw() {
  const n = puzzle.n, auto = autoCrossed();
  cells.forEach((b, i) => {
    const cat = cats.includes(i), wrong = isWrong(i) && (checking() || circled.includes(i)), cross = !cat && (crosses.includes(i) || auto.has(i));
    b.className = [marked.includes(i) ? 'mark' : '', circled.includes(i) ? 'circled' : '', i === target ? 'target' : '', wrong ? 'wrong' : '', i === fresh ? 'new' : ''].filter(Boolean).join(' ');
    const face = cat ? CAT : cross ? CROSS : '';
    if (b.dataset.face !== (cat ? 'p' : cross ? 'x' : '')) { b.innerHTML = face; b.dataset.face = cat ? 'p' : cross ? 'x' : ''; }
    b.tabIndex = i === at ? 0 : -1;
    b.setAttribute('aria-label', 'Row ' + (Math.floor(i / n) + 1) + ', column ' + (i % n + 1) + ', patch ' + (puzzle.patch[i] + 1) + ': ' + (cat ? (wrong ? 'cat, not right' : 'cat') : cross ? 'X' : 'empty'));
  });
  $('put').setAttribute('aria-pressed', catting);
  $('put').lastChild.textContent = catting ? 'Cat on' : 'Cat';
  $('level').textContent = R.LEVELS[puzzle.level].name + ': ' + cats.length + ' of ' + n + ' cats';
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
  fresh = -1;
}
function say(text) { msg = text; draw(); }
function keep() { past.push({ cats: cats.slice(), crosses: crosses.slice() }); clear(); }

// A tap marks an X or takes one off, and a double tap places a cat. The X shows at once: if a second tap comes soon enough,
// the first one is taken back and the cat goes down as a single change. With the Cat button on, one tap places a cat.
const SOON = 600; // thousandths of a second between the two taps, slow enough for unhurried fingers
let last = null; // the last tap: which square, when, what it did, and how things were before it
function tap(i, time) {
  if (isWon()) return;
  const before = last && last.i === i && time - last.time <= SOON ? last : null;
  last = null; at = i;
  // An extra tap right after a cat was placed or taken off is only a bounce.
  if (before && before.did === 'cat') return draw();
  if (cats.includes(i)) {
    keep(); cats = without(cats, i); last = { i, time, did: 'cat' };
    say('Cat taken off.'); return save();
  }
  if (before) { cats = before.cats; crosses = before.crosses; past.length = before.past; }
  if (before || catting) { place(i); last = { i, time, did: 'cat' }; return; }
  last = { i, time, did: 'x', cats: cats.slice(), crosses: crosses.slice(), past: past.length };
  cross(i);
}
function place(i) {
  const inWay = cats.filter((p) => R.clash(puzzle.n, puzzle.patch, p, i));
  // A cat that's already showing as wrong makes way. Any other has to be taken off first.
  const firm = inWay.filter((p) => !checking() || isRight(p));
  if (firm.length) {
    clear(); circled = firm.slice(0, 1);
    const why = R.clash(puzzle.n, puzzle.patch, firm[0], i);
    say(why === 'touch' ? 'That would touch this cat. No two cats can touch, even at a corner.' : 'This ' + why + ' already has its cat.');
    return save();
  }
  keep();
  cats = [...cats.filter((p) => !inWay.includes(p)), i]; crosses = without(crosses, i); fresh = i;
  save();
  if (isWon()) return win();
  const left = puzzle.n - cats.length;
  say(checking() && !isRight(i) ? 'That cat isn’t in the right place. Try another square.' : left === 1 ? 'Just one more to go.' : left + ' more to go.');
}
function cross(i) {
  if (!crosses.includes(i) && autoCrossed().has(i)) { clear(); return say('A cat already rules that square out.'); }
  keep();
  crosses = crosses.includes(i) ? without(crosses, i) : [...crosses, i];
  say(HOW);
  save();
}

// Fingers and mice are followed here from touch to lift, so a quick second tap can't get lost. Sliding across squares marks
// an X on each, or takes them off when it starts on an X, as one change. The click that follows a lift is skipped;
// a click with no touch before it comes from a keyboard or a screen reader, and counts as a tap.
const under = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return cells.findIndex((b) => b === el || b.contains(el)); };
const now = (e) => e.timeStamp || performance.now();
function mark(i) {
  if (i < 0 || stroke.did.has(i) || cats.includes(i) || autoCrossed().has(i)) return;
  stroke.did.add(i);
  crosses = stroke.on ? [...without(crosses, i), i] : without(crosses, i);
}
board.addEventListener('pointerdown', (e) => {
  lifted = 0; stroke = null;
  if (isWon() || !e.isPrimary || e.button > 0) return;
  const from = under(e);
  if (from >= 0) stroke = { from, at: from, on: !crosses.includes(from), did: new Set(), going: false };
});
addEventListener('pointermove', (e) => {
  if (!stroke || !e.isPrimary || catting) return;
  const i = under(e);
  if (!stroke.going) {
    if (i < 0 || i === stroke.from) return;
    stroke.going = true; last = null; keep(); mark(stroke.from);
  }
  // A fast slide can jump past squares between two reports, so the ones on the way are marked too.
  if (i >= 0) {
    const n = puzzle.n, a = stroke.at < 0 ? i : stroke.at, down = Math.floor(i / n) - Math.floor(a / n), over = i % n - a % n, steps = Math.max(Math.abs(down), Math.abs(over));
    for (let k = 1; k <= steps; k++) mark((Math.floor(a / n) + Math.round(down * k / steps)) * n + a % n + Math.round(over * k / steps));
    mark(i);
  }
  stroke.at = i;
  say(stroke.on ? 'Marking X’s.' : 'Taking X’s off.');
});
function lift(e) {
  if (!stroke || !e.isPrimary) return;
  const s = stroke;
  if (s.going) {
    if (!s.did.size) past.pop();
    save(); say(HOW);
  }
  stroke = null; lifted = now(e);
  if (!s.going && e.type === 'pointerup' && under(e) === s.from) tap(s.from, now(e));
}
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);

function undo() {
  if (isWon()) return;
  last = null;
  if (!past.length) return say('There’s nothing to undo.');
  const was = past.pop();
  cats = was.cats; crosses = was.crosses; clear();
  say('Took back your last change.');
  save();
}

// Hint: first a cat or an X that's wrong, then the easiest thing to work out, with the reason.
function hint() {
  if (isWon()) return;
  last = null;
  const badCat = cats.find((i) => !isRight(i));
  if (badCat !== undefined) { clear(); circled = [badCat]; at = badCat; return say('This cat isn’t in the right place. Tap it to take it off.'); }
  const badCross = crosses.find(isRight);
  if (badCross !== undefined) {
    keep(); crosses = without(crosses, badCross); circled = [badCross]; at = badCross;
    say('This square had an X by mistake, so it’s open again.');
    return save();
  }
  const open = new Set(study.all.filter((i) => !cats.includes(i) && !crosses.includes(i)));
  for (const p of cats) for (const j of study.hits[p]) open.delete(j);
  const s = R.nextStep(study, new Set(cats), open, 3);
  // The next step may lean on squares that a cat rules out but that have no X yet. Mark that cat's squares first, so the reason makes sense.
  const auto = autoCrossed(), bare = (i) => !open.has(i) && !cats.includes(i) && !crosses.includes(i) && !auto.has(i);
  const need = s ? s.of.filter(bare) : [];
  if (need.length) {
    const most = (p) => need.filter((i) => study.hits[p].has(i)).length;
    const p = cats.reduce((x, y) => (most(y) > most(x) ? y : x));
    const list = [...study.hits[p]].filter(bare);
    keep(); crosses = [...crosses, ...list]; circled = list; marked = [p]; at = p;
    say('The striped cat rules out its row, column and patch, and every square around it. The circled ones have an X now.');
    return save();
  }
  if (!s || s.put !== undefined) {
    clear();
    target = at = s ? s.put : puzzle.answer.map((c, r) => r * puzzle.n + c).find((i) => !cats.includes(i));
    marked = s ? s.show.filter((i) => i !== target) : [];
    const how = catting ? ' Tap it.' : ' Double tap it.';
    return say((s ? marked.length ? 'Only one square is still open in the striped ' + s.unit + ', so its cat goes here.' : 'This patch is just one square, so its cat goes here.' : 'This takes several steps to work out. A cat goes here.') + how);
  }
  keep();
  crosses = [...crosses, ...s.cross]; marked = s.show; circled = s.cross; at = s.cross[0];
  const one = s.cross.length === 1, many = WORDS[s.size];
  say(s.why === 'room'
    ? 'A striped square must hold this ' + s.unit + '’s cat. A cat ' + (one ? 'on the circled one' : 'on any circled one') + ' would block them all, so ' + (one ? 'it has' : 'they have') + ' an X now.'
    : s.from === 'patch'
      ? 'The ' + many + ' striped patches need a cat each, and that fills these ' + many + ' ' + s.to + 's. The circled squares have an X now.'
      : 'These ' + many + ' ' + s.from + 's need a cat each, and only ' + many + ' patches reach the striped squares. The circled squares have an X now.');
  save();
}

function win() {
  catting = false;
  say('Every cat has its own patch.');
  board.classList.add('done');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, p = puzzle;
  setTimeout(() => { if (puzzle === p && isWon()) $('won').showModal(); }, still ? 0 : 1300);
}

document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
  b.closest('dialog').close();
  begin(choose(b.dataset.level), START);
  draw(); save();
}));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('new').addEventListener('click', () => { $('clears').hidden = $('over').hidden = !past.length || isWon(); $('ask').showModal(); });
$('over').addEventListener('click', () => {
  $('ask').close(); last = null; keep(); cats = []; crosses = [];
  say('All cleared. Tap Undo if you want it back.'); save();
});
$('help-open').addEventListener('click', () => $('help').showModal());
$('put').addEventListener('click', () => {
  if (isWon()) return;
  catting = !catting; last = null; clear();
  say(catting ? 'One tap places a cat now. Tap the Cat button again to go back to X’s.' : HOW);
});
$('undo').addEventListener('click', undo);
$('hint').addEventListener('click', hint);
for (const [id, key, first] of [['check', CHECK, 'yes'], ['auto', AUTO, 'no']]) {
  $(id).checked = (load(key) || first) === 'yes';
  $(id).addEventListener('change', () => { store(key, $(id).checked ? 'yes' : 'no'); clear(); draw(); });
}

// A keyboard works too: arrows move, X marks a square, C places a cat, Space or Enter taps, H is a hint.
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase(), n = puzzle.n;
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] }[k];
  if (step) {
    e.preventDefault();
    if (cells.includes(document.activeElement)) {
      const r = Math.floor(at / n) + step[0], c = at % n + step[1];
      if (r >= 0 && c >= 0 && r < n && c < n) at = r * n + c;
    }
    draw(); cells[at].focus();
  } else if ((k === 'x' || k === 'c') && !isWon()) {
    last = null;
    if (cats.includes(at)) { keep(); cats = without(cats, at); say('Cat taken off.'); save(); } else if (k === 'x') cross(at); else place(at);
  }
  else if (k === 'h') hint();
});

$('key').innerHTML = picture(5, R.range(25).map((i) => [0, 0, 1, 1, 1, 0, 0, 2, 2, 1, 0, 2, 2, 2, 1, 3, 3, 2, 4, 4, 3, 3, 3, 4, 4][i]), [1, 0, 5, 3, 2])
  + R.range(25).map((i) => '<span>' + (i === 12 ? CAT : R.clash(5, [0, 0, 1, 1, 1, 0, 0, 2, 2, 1, 0, 2, 2, 2, 1, 3, 3, 2, 4, 4, 3, 3, 3, 4, 4], 12, i) ? CROSS : '') + '</span>').join('');
document.querySelectorAll('.catpic').forEach((el) => { el.innerHTML = CAT; });

resume();
draw();
save();
})();
