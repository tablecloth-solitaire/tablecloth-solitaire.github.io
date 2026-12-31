// The rules, the scoring and the computer player. Nothing about the page is in here.
const Rules = (() => {
const BOXES = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'three', 'four', 'house', 'short', 'long', 'five', 'any'];
const THREE = 6, FOUR = 7, HOUSE = 8, SHORT = 9, LONG = 10, FIVE = 11, ANY = 12;
const ROLLS = 3, TARGET = 63, BONUS = 35, EXTRA = 100;
const MODES = ['solo', 'easy', 'medium', 'hard', 'two'];

const sum = (list) => list.reduce((a, b) => a + b, 0);
const counts = (dice) => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const d of dice) c[d]++; return c; };
// The most dice in a row, like 4 for 2 3 4 5.
function longest(c) { let best = 0, n = 0; for (let d = 1; d <= 6; d++) { n = c[d] ? n + 1 : 0; if (n > best) best = n; } return best; }

// Once the Five alike box is filled, another five alike counts as a full house or a run too.
function points(box, dice, card) {
  const c = counts(dice), most = Math.max(...c), wild = most === 5 && card[FIVE] !== null;
  if (box < 6) return c[box + 1] * (box + 1);
  if (box === THREE) return most >= 3 ? sum(dice) : 0;
  if (box === FOUR) return most >= 4 ? sum(dice) : 0;
  if (box === HOUSE) return wild || (c.includes(3) && c.includes(2)) ? 25 : 0;
  if (box === SHORT) return wild || longest(c) >= 4 ? 30 : 0;
  if (box === LONG) return wild || longest(c) >= 5 ? 40 : 0;
  if (box === FIVE) return most === 5 ? 50 : 0;
  return sum(dice);
}
// 100 more for each five alike after one that scored 50.
const extra = (dice, card) => (Math.max(...counts(dice)) === 5 && card[FIVE] === 50 ? EXTRA : 0);

const top = (card) => sum(card.slice(0, 6).map((x) => x || 0));
const bonus = (card) => (top(card) >= TARGET ? BONUS : 0);
const total = (side) => sum(side.card.map((x) => x || 0)) + bonus(side.card) + side.extra;
const open = (card) => BOXES.map((_, i) => i).filter((i) => card[i] === null);

/* A game. Every step gives back a new one. */

const blank = () => ({ card: BOXES.map(() => null), extra: 0 });
function newGame(mode, first = 0) {
  return { mode, first, turn: first, sides: mode === 'solo' ? [blank()] : [blank(), blank()], dice: [0, 0, 0, 0, 0], kept: [false, false, false, false, false], used: 0, over: false };
}
const copy = (g) => JSON.parse(JSON.stringify(g));
const canRoll = (g) => !g.over && g.used < ROLLS && (g.used === 0 || g.kept.includes(false));
// below(6) gives a fair whole number from 0 to 5.
function roll(g, below) {
  if (!canRoll(g)) throw new Error('no roll');
  const n = copy(g);
  n.dice = n.dice.map((d, i) => (n.used && n.kept[i] ? d : below(6) + 1));
  if (!n.used) n.kept = n.kept.map(() => false);
  n.used++;
  return n;
}
function keep(g, i) { const n = copy(g); if (n.used && n.used < ROLLS) n.kept[i] = !n.kept[i]; return n; }
const canScore = (g, box) => !g.over && g.used > 0 && g.sides[g.turn].card[box] === null;
function score(g, box) {
  if (!canScore(g, box)) throw new Error('no score');
  const n = copy(g), side = n.sides[n.turn];
  side.extra += extra(g.dice, side.card);
  side.card[box] = points(box, g.dice, g.sides[g.turn].card);
  n.over = n.sides.every((s) => !open(s.card).length);
  if (n.over) return n;
  n.turn = (n.turn + 1) % n.sides.length;
  n.dice = [0, 0, 0, 0, 0];
  n.kept = n.kept.map(() => false);
  n.used = 0;
  return n;
}
// Is this a saved game that could really have happened?
function isWhole(g) {
  const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  if (!g || !MODES.includes(g.mode) || typeof g.over !== 'boolean' || !int(g.used, 0, ROLLS) || !Array.isArray(g.sides) || g.sides.length !== (g.mode === 'solo' ? 1 : 2)) return false;
  if (!int(g.turn, 0, g.sides.length - 1) || !int(g.first, 0, g.sides.length - 1)) return false;
  if (!Array.isArray(g.dice) || g.dice.length !== 5 || !g.dice.every((d) => (g.used ? int(d, 1, 6) : d === 0))) return false;
  if (!Array.isArray(g.kept) || g.kept.length !== 5 || !g.kept.every((k) => typeof k === 'boolean')) return false;
  const could = (x, b) => x === null || (b < 6 ? int(x, 0, 5 * (b + 1)) && x % (b + 1) === 0 : b === HOUSE ? x === 0 || x === 25 : b === SHORT ? x === 0 || x === 30 : b === LONG ? x === 0 || x === 40 : b === FIVE ? x === 0 || x === 50 : int(x, 0, 30));
  if (!g.sides.every((s) => s && Array.isArray(s.card) && s.card.length === 13 && s.card.every(could) && int(s.extra, 0, 1200) && s.extra % EXTRA === 0)) return false;
  const done = g.sides.map((s) => 13 - open(s.card).length);
  if (g.over) return done.every((n) => n === 13);
  if (done[g.turn] === 13) return false;
  return g.sides.length === 1 || (g.turn === g.first ? done[0] === done[1] : done[g.first] === done[g.turn] + 1);
}

/* The computer player, and the hints. For the dice on the table it works out every way the rest of the turn can go,
   and what each open box is worth holding on to. It never sees a roll before it's made. */

// All the hands of up to five dice, in order. FACES[k] is one of them, NEXT[k][d] is the same with one more die d.
const FACES = [], INDEX = new Map(), NEXT = [], KEEPS = [];
(function make(list, from) {
  INDEX.set(list.join(''), FACES.length);
  FACES.push(list);
  if (list.length < 5) for (let d = from; d <= 6; d++) make(list.concat(d), d);
})([], 1);
const indexOf = (dice) => INDEX.get(dice.slice().sort((a, b) => a - b).join(''));
FACES.forEach((list, k) => {
  NEXT[k] = list.length < 5 ? [1, 2, 3, 4, 5, 6].map((d) => indexOf(list.concat(d))) : null;
  if (list.length === 5) {
    const seen = new Set();
    for (let m = 0; m < 32; m++) seen.add(indexOf(list.filter((_, i) => m >> i & 1)));
    KEEPS[k] = [...seen];
  }
});
const BYSIZE = [4, 3, 2, 1, 0].map((n) => FACES.map((_, k) => k).filter((k) => FACES[k].length === n));
const FULL = FACES.map((_, k) => k).filter((k) => FACES[k].length === 5);

// What a box brings in on average: when it's the only thing to play for, and over a whole game.
const ALONE = [2.1, 4.2, 6.3, 8.4, 10.5, 12.6, 15.2, 5.6, 9.2, 18.5, 10.6, 2.3, 23.3];
const WHOLE = [2.1, 5.3, 8.6, 12.2, 15.7, 19.2, 21.7, 13.1, 22.6, 29.5, 32.7, 16.9, 22];
const HOLD = 4;
const worth = (box, left) => ALONE[box] + (WHOLE[box] - ALONE[box]) * (1 - Math.exp(-(left - 1) / HOLD));
// How likely the 35 bonus is, from the points on top and the number boxes still open.
const bell = (z) => 1 / (1 + Math.exp(-1.7 * z));
function chanceOfBonus(points, boxes) {
  if (points >= TARGET) return 1;
  if (points + sum(boxes.map((b) => 5 * (b + 1))) < TARGET) return 0;
  const mean = sum(boxes.map((b) => WHOLE[b])), spread = Math.sqrt(sum(boxes.map((b) => (b + 1) * (b + 1))));
  return bell((points + mean - TARGET + 0.5) / spread);
}
// What it's worth to end the turn with these dice in this box.
function valueOf(box, dice, card, careful) {
  const boxes = open(card), left = boxes.length;
  let v = points(box, dice, card) + extra(dice, card) - worth(box, left);
  if (box < 6 && careful) {
    const before = boxes.filter((b) => b < 6), now = top(card);
    v += BONUS * (chanceOfBonus(now + points(box, dice, card), before.filter((b) => b !== box)) - chanceOfBonus(now, before));
  }
  return v;
}
// The best box for each full hand, then the value of each hand to keep with one roll to go, then with two.
function plan(card, careful = true) {
  const end = [], box = [];
  for (const k of FULL) for (const b of open(card)) { const v = valueOf(b, FACES[k], card, careful); if (end[k] === undefined || v > end[k]) { end[k] = v; box[k] = b; } }
  const spread = (v) => { const e = v.slice(); for (const ks of BYSIZE) for (const k of ks) e[k] = NEXT[k].reduce((s, n) => s + e[n], 0) / 6; return e; };
  const one = spread(end), two = [];
  for (const k of FULL) two[k] = Math.max(...KEEPS[k].map((n) => one[n]));
  return { end, box, after: [null, one, spread(two)] };
}
// How shaky each level's judgment is, in points, and whether it plays for the bonus.
const LEVELS = { easy: { shake: 9, careful: false }, medium: { shake: 4, careful: true }, hard: { shake: 0, careful: true } };
// Says which dice to keep ({ keep: [true, false, ...] }) or which box to fill ({ box }).
function choose(g, level, chance) {
  const { shake, careful } = LEVELS[level], card = g.sides[g.turn].card, k = indexOf(g.dice), left = ROLLS - g.used;
  const wobble = () => (shake ? shake * (chance() + chance() + chance() - 1.5) : 0);
  const p = plan(card, careful);
  if (left) {
    let best = null, most = -Infinity;
    for (const n of KEEPS[k]) { const v = p.after[left][n] + (FACES[n].length === 5 ? 0 : wobble()); if (v > most + 1e-9) { most = v; best = n; } }
    if (FACES[best].length < 5) {
      const want = FACES[best].slice();
      // Keep the dice that are already kept, where there's a choice between equal ones.
      const order = [0, 1, 2, 3, 4].sort((a, b) => g.kept[b] - g.kept[a] || a - b), keep = [false, false, false, false, false];
      for (const i of order) { const at = want.indexOf(g.dice[i]); if (at >= 0) { want.splice(at, 1); keep[i] = true; } }
      return { keep };
    }
  }
  let best = null, most = -Infinity;
  for (const b of open(card)) { const v = valueOf(b, g.dice, card, careful) + wobble() * 0.6; if (v > most) { most = v; best = b; } }
  return { box: best };
}

return { BOXES, THREE, FOUR, HOUSE, SHORT, LONG, FIVE, ANY, ROLLS, TARGET, BONUS, EXTRA, MODES, LEVELS, counts, longest, points, extra, top, bonus, total, open, newGame, canRoll, roll, keep, canScore, score, isWhole, choose, plan, indexOf, FACES };
})();
if (typeof module !== 'undefined') module.exports = Rules;
