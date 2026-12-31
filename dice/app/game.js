// Draws the game and handles the taps. The rules and the computer player are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-dice.game.v1', BEST = 'tablecloth-dice.best', KNOWN = 'tablecloth-dice.known';
const LEVELS = { solo: 'Just you', easy: 'Easy', medium: 'Medium', hard: 'Hard', two: 'Two players' };
const NAMES = ['Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Three alike', 'Four alike', 'Full house', 'Short run', 'Long run', 'Five alike', 'Anything'];
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const NEEDS = {
  [R.THREE]: 'three dice the same. It pays all five dice added up',
  [R.FOUR]: 'four dice the same. It pays all five dice added up',
  [R.HOUSE]: 'three of one number and two of another. It pays 25',
  [R.SHORT]: 'four numbers in a row, like 2 3 4 5. It pays 30',
  [R.LONG]: 'five numbers in a row, like 2 3 4 5 6. It pays 40',
  [R.FIVE]: 'all five dice the same. It pays 50',
};
const $ = (id) => document.getElementById(id);
function show(id) { $(id).showModal(); $(id).scrollTop = 0; }
const pts = (n) => n + (n === 1 ? ' point' : ' points');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let game, msg = '', view = 0, picked = null, hinted = [], last = null, rolling = false, resting = false, fast = false, timer = 0, next = null;

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store(SAVE, JSON.stringify(game));

// A fair whole number from 0 to n - 1, from the browser's own random source. Every face of every die comes up as often as the others.
function below(n) {
  const limit = Math.floor(4294967296 / n) * n, box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= limit);
  return box[0] % n;
}
const chance = () => below(1e6) / 1e6;

const robot = (side = game.turn) => side === 1 && ['easy', 'medium', 'hard'].includes(game.mode);
// While the last score is still showing (resting), the next roll can already be made.
const mine = () => !game.over && !robot() && !rolling && (!timer || resting);
const nameOf = (side) => (game.mode === 'two' ? 'Player ' + (side + 1) : side ? 'Computer' : 'You');
const who = (side) => (game.mode === 'two' ? nameOf(side) : side ? 'The computer' : 'You');
function stop() { clearTimeout(timer); timer = 0; next = null; resting = false; }
function later(f, ms) { stop(); next = () => { stop(); f(); }; timer = setTimeout(next, fast ? 0 : ms); }

/* The dice and the card stay in the page. Only what's on them changes. */

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const face = (d) => '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="3" y="3" width="94" height="94" rx="20"/>' + PIPS[d].map((p) => '<circle cx="' + (26 + (p % 3) * 24) + '" cy="' + (26 + Math.floor(p / 3) * 24) + '" r="10.5"/>').join('') + '</svg>';
const dice = [0, 1, 2, 3, 4].map((i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = '<span class="cube"></span><span class="tag">Kept</span>';
  b.addEventListener('click', () => tapDie(i));
  $('dice').append(b);
  return { b, cube: b.firstChild, d: -1 };
});
const boxes = R.BOXES.map((_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = (i < 6 ? '<span class="small">' + face(i + 1) + '</span>' : '') + '<span class="name">' + NAMES[i] + '</span><span class="value"></span>';
  b.addEventListener('click', () => tapBox(i));
  $('card').append(b);
  if (i === 5) { const p = document.createElement('p'); p.className = 'bonus'; p.id = 'bonus'; $('card').append(p); }
  return { b, value: b.lastChild };
});

function draw(fresh = []) {
  const g = game, side = g.sides[view], preview = !rolling && view === g.turn && g.used > 0 && !g.over && !(robot() && picked === null);
  dice.forEach((x, i) => {
    const d = g.dice[i], kept = g.kept[i] && g.used > 0;
    if (x.d !== d || fresh.includes(i)) { x.cube.innerHTML = d ? face(d) : ''; x.d = d; }
    x.b.className = (d ? '' : 'none') + (kept ? ' kept' : '') + (hinted.includes(i) ? ' hint' : '');
    x.b.disabled = !d || robot() || g.over;
    x.b.setAttribute('aria-pressed', String(kept));
    x.b.setAttribute('aria-label', d ? 'Die ' + (i + 1) + ', showing ' + d + (kept ? ', kept' : '') : 'Die ' + (i + 1) + ', not rolled yet');
  });
  boxes.forEach((x, i) => {
    const got = side.card[i], can = got === null, now = can && preview ? R.points(i, g.dice, side.card) : null, plus = now === null ? 0 : R.extra(g.dice, side.card);
    const shown = !can ? got + (i === R.FIVE ? side.extra : 0) : now === null ? '' : robot() && picked !== i ? '' : now + plus;
    x.value.textContent = shown;
    x.b.className = 'box' + (can ? '' : ' done') + (shown !== '' && can ? (shown ? ' now' : ' now zero') : '') + (picked === i && view === g.turn ? ' picked' : '') + (last && last.side === view && last.box === i ? ' last' : '');
    x.b.setAttribute('aria-pressed', String(picked === i && view === g.turn));
    x.b.setAttribute('aria-label', NAMES[i] + ', ' + (!can ? 'filled with ' + shown : shown === '' ? 'empty' : 'empty, would score ' + shown));
  });
  const up = R.top(side.card), won = R.bonus(side.card), left = side.card.slice(0, 6).includes(null);
  $('bonus').innerHTML = '<span class="name">Bonus ' + R.BONUS + '</span><span class="far">' + (won || !left ? '<strong>' + won + '</strong>' : up + ' of ' + R.TARGET) + '</span>';
  $('bonus').classList.toggle('done', !!won || !left);
  $('card').className = 'card' + (view ? ' other' : '');
  $('card').setAttribute('aria-label', (nameOf(view) === 'You' ? 'Your' : nameOf(view) + '’s') + ' score card');
  [0, 1].forEach((s) => {
    const b = $('side' + s), on = s < g.sides.length;
    b.hidden = !on;
    if (!on) return;
    b.innerHTML = '<span>' + nameOf(s) + '</span> <strong>' + R.total(g.sides[s]) + '</strong>';
    b.classList.toggle('on', view === s);
    b.disabled = g.sides.length === 1;
    b.setAttribute('aria-pressed', String(view === s));
  });
  const best = +load(BEST) || 0;
  $('best').hidden = g.sides.length > 1;
  $('best').innerHTML = best ? 'Your best <strong>' + best + '</strong>' : 'No best score yet';
  $('level').textContent = LEVELS[g.mode];

  const free = g.used ? g.kept.filter((k) => !k).length : 5, more = R.ROLLS - g.used;
  const skip = robot() && !g.over;
  $('roll').innerHTML = g.over ? 'Play again' : skip ? 'Skip ahead' : (more ? 'Roll ' + (free || '') + (free === 1 ? ' die' : ' dice') : 'Roll') + '<small>' + (more ? more + (more === 1 ? ' roll left' : ' rolls left') : 'No rolls left') + '</small>';
  $('roll').disabled = skip || g.over ? fast : !mine() || !R.canRoll(g);
  $('roll').classList.toggle('glad', !g.over && mine() && g.used === 0);
  const ready = mine() && picked !== null && R.canScore(g, picked), here = g.sides[g.turn].card;
  $('score').textContent = ready ? 'Score ' + (R.points(picked, g.dice, here) + R.extra(g.dice, here)) : 'Score';
  $('score').disabled = !ready;
  $('hint').disabled = !mine();
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
function say(text) { msg = text; draw(); }
function clear() { picked = null; hinted = []; }

/* Your turn */

function rollNow() {
  const was = game.used ? game.kept.slice() : [false, false, false, false, false];
  clear();
  last = null;
  view = game.turn;
  game = R.roll(game, below);
  // Five alike is kept for you, so the next tap on Roll can't lose it.
  if (!robot() && game.used < R.ROLLS && Math.max(...R.counts(game.dice)) === 5) game.kept = [true, true, true, true, true];
  save();
  rolling = true;
  msg = robot() ? 'The computer is rolling.' : 'Rolling…';
  const fresh = [0, 1, 2, 3, 4].filter((i) => !was[i]);
  draw(fresh);
  fresh.forEach((i) => { dice[i].cube.classList.remove('roll'); void dice[i].cube.offsetWidth; dice[i].cube.classList.add('roll'); });
  later(() => { rolling = false; dice.forEach((x) => x.cube.classList.remove('roll')); robot() ? think() : say(rolledText()); }, calm ? 150 : 620);
}
function rolledText() {
  const card = game.sides[game.turn].card, left = R.ROLLS - game.used;
  if (Math.max(...R.counts(game.dice)) === 5) return card[R.FIVE] === null ? 'Five alike! That’s a full basket, worth 50.' : R.extra(game.dice, card) ? 'Five alike again! That’s 100 extra in any box you pick.' : 'Five alike! It counts as a full house or a run, too.';
  if (!left) return 'That was your last roll. Tap a box on the card to fill.';
  if (!load(KNOWN)) return 'Tap the dice to keep, then roll the rest. Blue numbers show what each box pays.';
  return left === 1 ? 'Keep some and roll once more, or tap a box to score.' : 'Tap the dice to keep and roll again, or tap a box to score.';
}
function tapDie(i) {
  if (!mine()) return;
  if (game.used === R.ROLLS) return say('No rolls left this turn. Tap a box on the card to fill.');
  hinted = [];
  picked = null;
  game = R.keep(game, i);
  save();
  store(KNOWN, 'yes');
  const n = game.kept.filter(Boolean).length;
  say(n === 5 ? 'You’re keeping all five. Tap a box to score, or tap a die to let it go.' : n ? 'Keeping ' + listed(game.dice.filter((_, k) => game.kept[k])) + '. ' + (n === 4 ? 'The other one gets rolled again.' : 'The other ' + WORDS[5 - n] + ' get rolled again.') : 'Not keeping any. All five get rolled again.');
}
function listed(list) {
  const l = list.slice().sort((a, b) => a - b);
  if (new Set(l).size === 1) return (l.length === 1 ? 'the ' : WORDS[l.length] + ' ') + l[0] + (l.length > 1 ? 's' : '');
  return l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
}
// What a box would pay for these dice, and why.
function why(box) {
  const card = game.sides[game.turn].card, n = R.points(box, game.dice, card), c = R.counts(game.dice);
  const plus = R.extra(game.dice, card) ? ' Plus 100 for another five alike.' : '';
  if (box < 6) return (n ? NAMES[box] + ': ' + WORDS[c[box + 1]] + ' ' + (box + 1) + (c[box + 1] > 1 ? 's make ' : ' makes ') + n + '.' : 'You have no ' + (box + 1) + 's, so ' + NAMES[box] + ' would get 0.') + plus;
  if (box === R.ANY) return 'Anything: your dice add up to ' + n + '.' + plus;
  if (!n) return NAMES[box] + ' needs ' + NEEDS[box].split('. ')[0] + '. This would put a 0 there.';
  if (box === R.THREE || box === R.FOUR) return NAMES[box] + ': your dice add up to ' + n + '.' + plus;
  return NAMES[box] + ' pays ' + n + '.' + plus;
}
function tapBox(i) {
  const card = game.sides[view].card, about = i < 6 ? NAMES[i] + ' adds up your ' + (i + 1) + 's.' : i === R.ANY ? 'Anything adds up all five dice, whatever they are.' : NAMES[i] + ' needs ' + NEEDS[i] + '.';
  if (card[i] !== null) return say(NAMES[i] + ' is filled. ' + (view === game.turn && !game.over ? 'Each box is used once.' : 'It got ' + pts(card[i]) + '.'));
  if (view !== game.turn || !mine()) return say(about);
  if (!game.used) return say(about + ' Roll first.');
  hinted = [];
  picked = picked === i ? null : i;
  say(picked === null ? rolledText() : why(i));
}
// "24 in Fours. 100 + 24 = 124." The sum is there so it's plain where the total comes from.
function told(before, after, side, box) {
  const a = R.total(before), b = R.total(after), got = after.card[box] + after.extra - before.extra, plus = R.bonus(after.card) - R.bonus(before.card);
  return who(side) + ' put ' + got + ' in ' + NAMES[box] + '. ' + (plus ? 'That earns the bonus! ' : '') + a + ' + ' + got + (plus ? ' + ' + plus : '') + ' = ' + b + '.';
}
function fill(box) {
  const side = game.turn, before = game.sides[side], next = R.score(game, box);
  const text = told(before, next.sides[side], side, box);
  clear();
  game = next;
  last = { side, box };
  view = side;
  save();
  if (game.over) { finish(); fast = false; say(text); later(showEnd, 1500); return draw(); }
  if (game.sides.length === 1) return say(text + ' Roll when you’re ready.');
  const seen = game.mode === 'two' ? 1900 : robot(side) ? 2300 : 1900;
  say(text);
  if (robot()) { later(computer, seen); return draw(); }
  // Your card comes back by itself. The words stay until you roll.
  const to = game.turn;
  msg = text + (game.mode === 'two' ? ' Now ' + nameOf(to) + '.' : ' Your turn.');
  later(() => { fast = false; view = to; draw(); }, seen);
  resting = true;
  draw();
}

function hint() {
  if (!game.used) return say('Roll first. Then I can tell you which dice to keep.');
  const { keep, box } = R.choose(game, 'hard', chance), card = game.sides[game.turn].card;
  if (keep) {
    hinted = [0, 1, 2, 3, 4].filter((i) => keep[i]);
    game = { ...game, kept: keep };
    picked = null;
    save();
    store(KNOWN, 'yes');
    const list = game.dice.filter((_, i) => keep[i]);
    return say(list.length ? 'I’d keep ' + listed(list) + '. ' + reason(list, card) : 'There’s nothing much here. I’d roll all five again.');
  }
  hinted = [];
  picked = box;
  const n = R.points(box, game.dice, card);
  say(n ? 'I’d score now. ' + why(box) : 'Nothing fits, so something has to get a 0. ' + NAMES[box] + ' costs you the least.');
}
// Only names boxes that are still open.
function reason(list, card) {
  const c = R.counts(list), most = Math.max(...c), n = c.lastIndexOf(most), kinds = c.filter(Boolean).length, free = (b) => card[b] === null;
  if (kinds === 1) {
    const goals = [n - 1, ...(most >= 2 ? [R.THREE, R.FOUR, R.FIVE] : [])].filter(free).map((b) => NAMES[b]);
    if (goals.length > 2) goals.length = 2;
    if (goals.length) return (list.length > 1 ? 'They’re' : 'It’s') + ' a start on ' + goals.join(' or ') + '.';
    if (free(R.HOUSE) && most >= 2) return 'They could grow into a Full house.';
    return free(R.ANY) ? 'High dice help in Anything.' : '';
  }
  if (most === 2 && kinds === 2 && list.length === 4 && free(R.HOUSE)) return 'One more of either makes a Full house.';
  if (most === 1) {
    const run = R.longest(c);
    if (run >= 4 && free(R.LONG)) return 'One more in a row makes a Long run.';
    if (list.length >= 2 && (free(R.SHORT) || free(R.LONG))) return 'They fit a ' + (free(R.SHORT) ? 'Short' : 'Long') + ' run.';
  }
  return free(R.ANY) ? 'High dice help in Anything.' : 'It gives you the best odds.';
}

/* The computer's turn, one step at a time, slow enough to follow */

function computer() {
  view = 1;
  rollNow();
}
function think() {
  if (!robot() || game.over) return;
  const go = R.choose(game, game.mode, chance);
  if (go.keep) {
    game = { ...game, kept: go.keep };
    save();
    const list = game.dice.filter((_, i) => go.keep[i]);
    say('The computer ' + (list.length ? 'keeps ' + listed(list) : 'keeps nothing') + '.');
    later(rollNow, 1500);
  } else {
    picked = go.box;
    say('The computer picks ' + NAMES[go.box] + '.');
    later(() => fill(go.box), 1300);
  }
  draw();
}

/* The end */

let fresh = false;
function finish() {
  fresh = false;
  if (game.mode !== 'solo') return;
  const t = R.total(game.sides[0]);
  if (t > (+load(BEST) || 0)) { fresh = true; store(BEST, String(t)); }
}
function showEnd() {
  if (!game.over || $('end').open) return;
  const t = game.sides.map(R.total), solo = t.length === 1, best = +load(BEST) || 0;
  $('end-title').textContent = solo ? (fresh ? 'Your best yet: ' + t[0] + '!' : 'You scored ' + t[0]) : t[0] === t[1] ? 'It’s a tie!' : game.mode === 'two' ? nameOf(t[0] > t[1] ? 0 : 1) + ' won!' : t[0] > t[1] ? 'You won!' : 'The computer won this time';
  $('end-text').textContent = solo ? (fresh ? '' : 'Your best is ' + best + '.') : t[0] === t[1] ? 'You both got ' + t[0] + '.' : Math.max(...t) + ' to ' + Math.min(...t) + '.';
  $('end-text').hidden = !$('end-text').textContent;
  const row = (name, f, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th scope="row">' + name + '</th>' + game.sides.map((s) => '<td>' + f(s) + '</td>').join('') + '</tr>';
  const low = (s) => s.card.slice(6).reduce((a, b) => a + b, 0);
  $('end-sum').innerHTML = (solo ? '' : '<tr><td></td>' + game.sides.map((_, i) => '<th scope="col">' + nameOf(i) + '</th>').join('') + '</tr>')
    + row('Ones to Sixes', (s) => R.top(s.card)) + row('Bonus', (s) => R.bonus(s.card)) + row('The other boxes', low)
    + (game.sides.some((s) => s.extra) ? row('Extra five alikes', (s) => s.extra) : '') + row('Total', R.total, 'total');
  show('end');
}

function start(mode, first = 0) {
  stop();
  clear();
  last = null;
  rolling = fast = false;
  dice.forEach((x) => x.cube.classList.remove('roll'));
  game = R.newGame(mode, first);
  view = game.turn;
  save();
  if (robot()) { say('The computer goes first.'); later(computer, 1300); return draw(); }
  say((mode === 'two' ? nameOf(game.turn) + ' goes first. ' : '') + 'Roll all five dice to start.');
}
// The other side starts the next game.
const again = () => start(game.mode, game.sides.length > 1 ? 1 - game.first : 0);

$('roll').addEventListener('click', () => {
  if (game.over) return again();
  if (robot()) { fast = true; if (next) next(); return; }
  if (mine() && R.canRoll(game)) rollNow();
});
$('score').addEventListener('click', () => { if (mine() && picked !== null) fill(picked); });
$('hint').addEventListener('click', () => { if (mine()) hint(); });
[0, 1].forEach((s) => $('side' + s).addEventListener('click', () => { view = s; draw(); }));
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); start(b.dataset.mode); }));
$('new').addEventListener('click', () => { $('clears').hidden = game.over || game.sides.every((s) => s.card.every((x) => x === null)); show('ask'); });
$('help-open').addEventListener('click', () => show('help'));
$('end-again').addEventListener('click', () => { $('end').close(); again(); });
$('end-other').addEventListener('click', () => { $('end').close(); $('clears').hidden = true; show('ask'); });
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

function resume() {
  let was = null;
  try { was = JSON.parse(load(SAVE)); } catch (e) { /* unreadable save: start a new game */ }
  if (!R.isWhole(was)) return start('easy');
  game = was;
  view = game.turn;
  if (game.over) { say('This game is finished.'); return showEnd(); }
  if (robot()) {
    say('Here’s your game. It’s the computer’s turn.');
    later(game.used ? think : computer, 1300);
    return draw();
  }
  say('Here’s your game. ' + (game.used ? (game.used < R.ROLLS ? 'You have ' + (R.ROLLS - game.used) + (game.used === 2 ? ' roll' : ' rolls') + ' left.' : 'Tap a box on the card to fill.') : (game.mode === 'two' ? nameOf(game.turn) + ', roll' : 'Roll') + ' when you’re ready.'));
}
resume();
})();
