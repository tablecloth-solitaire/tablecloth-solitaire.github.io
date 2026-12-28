// The rules: letters, the board, checking and scoring words, and the computer player. Nothing about the page is in here.
// A square holds '' (empty), a small letter, or a capital letter for a blank that stands for that letter. q is always QU. '?' is a blank in the hand.
const Rules = (() => {
const HAND = 7;
const VALUES = { a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 3, h: 3, i: 1, j: 7, k: 5, l: 2, m: 3, n: 2, o: 1, p: 3, q: 9, r: 2, s: 1, t: 1, u: 2, v: 5, w: 3, x: 7, y: 4, z: 8, '?': 0 };
// The three trays. across: squares from side to side. bowl: how many of each letter. marks: row, column and what it does. Each mark is then turned a quarter of the way round, three times, like a pinwheel.
const TRAYS = {
  regular: { across: 9, bowl: 'a4 b1 c1 d2 e6 f1 g1 h1 i4 j1 k1 l2 m1 n2 o4 p1 q1 r2 s3 t3 u2 v1 w1 x1 y1 z1 ?2',
    marks: [[0, 2, '2×'], [0, 7, '+10'], [2, 3, '+5'], [1, 5, '+5']] },
  big: { across: 11, bowl: 'a7 b2 c2 d3 e10 f2 g2 h2 i6 j1 k1 l3 m2 n4 o6 p2 q1 r4 s4 t4 u3 v1 w2 x1 y2 z1 ?2',
    marks: [[0, 3, '2×'], [3, 4, '2×'], [0, 8, '+10'], [2, 2, '+5'], [1, 6, '+5']] },
  full: { across: 15, bowl: 'a9 b2 c3 d4 e12 f2 g2 h3 i8 j1 k2 l4 m3 n5 o7 p2 q1 r5 s5 t6 u3 v2 w2 x1 y3 z1 ?2',
    marks: [[0, 4, '2×'], [4, 3, '2×'], [6, 1, '2×'], [0, 10, '+10'], [2, 12, '+10'], [2, 6, '+5'], [6, 4, '+5'], [0, 7, '+5'], [5, 6, '+5']] },
};
let N, MIDDLE, MARKS, COUNTS;
function setTray(which) {
  const t = TRAYS[which];
  N = t.across; MIDDLE = (N * N - 1) / 2; MARKS = Array(N * N).fill('');
  for (let [r, c, what] of t.marks) for (let k = 0; k < 4; k++) { MARKS[r * N + c] = what; [r, c] = [c, N - 1 - r]; }
  COUNTS = t.bowl.split(' ').map((x) => [x[0], Number(x.slice(1))]);
}
setTray('regular');
const points = (c) => (c >= 'a' && c <= 'z' ? VALUES[c] : 0);
const isVowel = (c) => 'aeiou'.includes(c);
const extraFor = (count) => (count >= 7 ? 25 : count === 6 ? 10 : count === 5 ? 5 : 0);

// ---- The words, unpacked from words.js into a tree of letters ----
let first, next, letter, ends, lowest, size;
const HEADS = Array.from({ length: 87 }, (_, k) => String.fromCharCode(k + 40)).filter((c) => c !== '\\' && (c < 'a' || c > 'z')); // the marks before each word
const HEAD = new Uint8Array(127); HEADS.forEach((c, k) => { HEAD[c.charCodeAt(0)] = k; });
function unpack(...texts) { // words.js, and words-long.js for the full tray
  const room = texts.reduce((n, t) => n + t.length, 2);
  first = new Int32Array(room); next = new Int32Array(room); letter = new Uint8Array(room); ends = new Uint8Array(room).fill(9); lowest = new Uint8Array(room).fill(9);
  const last = new Int32Array(room);
  size = 1;
  texts.forEach((text, more) => {
    const path = [0];
    for (let i = 0; i < text.length;) {
      const code = HEAD[text.charCodeAt(i++)], level = Math.floor(code / 15);
      path.length = code % 15 + 1;
      let at = path[path.length - 1];
      for (let c = text.charCodeAt(i); c >= 97 && c <= 122; c = text.charCodeAt(++i)) {
        let n = more ? step(at, c - 97) : 0;
        if (!n) {
          n = size++;
          letter[n] = c - 97;
          if (last[at]) next[last[at]] = n; else first[at] = n;
          last[at] = n;
        }
        at = n; path.push(n);
      }
      ends[at] = level;
      for (const n of path) if (lowest[n] > level) lowest[n] = level;
    }
  });
}
const step = (node, l) => { let n = first[node]; while (n && letter[n] !== l) n = next[n]; return n; };
// How well known a word is: 0 everyday, 1 common, 2 well known, 3 it counts but few people play it, 9 not a word.
function levelOf(word) {
  let at = 0;
  for (const c of word.toLowerCase()) { at = step(at, c.charCodeAt(0) - 97); if (!at) return 9; }
  return ends[at];
}

// ---- Checking and scoring what someone puts down: a list of { i: square, c: letter } ----
function wordThrough(board, i, across) {
  const d = across ? 1 : N, place = (j) => (across ? j % N : Math.floor(j / N));
  while (place(i) > 0 && board[i - d]) i -= d;
  const cells = [i];
  while (place(i) < N - 1 && board[i + d]) cells.push(i += d);
  return cells;
}
const spell = (cells, board) => cells.map((i) => board[i]).join('').toLowerCase();
const show = (word) => word.replace(/q/g, 'qu').toUpperCase();
function check(before, put) {
  const board = before.slice(), fresh = new Set();
  for (const { i, c } of put) { board[i] = c; fresh.add(i); }
  if (!put.length) return { why: 'nothing' };
  const at = put.map((p) => p.i).sort((a, b) => a - b), a = at[0];
  const oneRow = at.every((i) => Math.floor(i / N) === Math.floor(a / N)), oneColumn = at.every((i) => i % N === a % N);
  if (!oneRow && !oneColumn) return { why: 'line' };
  const main = put.length > 1 ? wordThrough(board, a, oneRow) : null;
  if (main && !at.every((i) => main.includes(i))) return { why: 'gap' };
  if (before.every((c) => !c)) {
    if (!fresh.has(MIDDLE)) return { why: 'middle' };
    if (put.length < 2) return { why: 'short' };
  }
  const found = [];
  if (main) { found.push(main); for (const i of at) { const w = wordThrough(board, i, !oneRow); if (w.length > 1) found.push(w); } }
  else for (const across of [true, false]) { const w = wordThrough(board, a, across); if (w.length > 1) found.push(w); }
  if (!before.every((c) => !c) && !found.some((w) => w.some((i) => !fresh.has(i))) ) return { why: 'apart' };
  let total = extraFor(put.length);
  const words = found.map((cells) => {
    let sum = 0, times = 1;
    for (const i of cells) { sum += points(board[i]); if (fresh.has(i) && MARKS[i] === '2×') times *= 2; }
    total += sum * times;
    const word = spell(cells, board);
    return { word, cells, level: levelOf(word), points: sum * times };
  });
  for (const i of at) if (MARKS[i][0] === '+') total += Number(MARKS[i]);
  const bad = words.filter((w) => w.level === 9).map((w) => w.word);
  return { why: bad.length ? 'word' : 'fine', bad, words, total };
}

// ---- Every way to play a hand, using words no harder than `top` ----
function everyPlay(board, hand, top, justOne) { // justOne: stop at the first play found
  const have = new Array(26).fill(0), plays = [], empty = board.every((c) => !c);
  let blanks = 0;
  for (const c of hand) if (c === '?') blanks++; else have[c.charCodeAt(0) - 97]++;
  const code = (c) => c.toLowerCase().charCodeAt(0) - 97;
  for (const across of [true, false]) {
    const d = across ? 1 : N, e = across ? N : 1;
    for (let line = 0; line < N; line++) {
      const sq = (k) => line * e + k * d;
      // For each empty square, the letters that make a word the other way. null means nothing is beside it.
      const fits = [];
      for (let k = 0; k < N; k++) {
        const i = sq(k);
        if (board[i] || !((line > 0 && board[i - e]) || (line < N - 1 && board[i + e]))) { fits.push(null); continue; }
        let a = i, z = i;
        while ((across ? Math.floor(a / N) : a % N) > 0 && board[a - e]) a -= e;
        while ((across ? Math.floor(z / N) : z % N) < N - 1 && board[z + e]) z += e;
        let ok = 0;
        for (let l = 0; l < 26; l++) {
          let n = 0;
          for (let j = a; j <= z; j += e) { n = step(n, j === i ? l : code(board[j])); if (!n) break; }
          if (n && ends[n] <= top) ok |= 1 << l;
        }
        fits.push(ok);
      }
      const put = [];
      const walk = (k, node, joined) => {
        if (justOne && plays.length) return;
        const here = k < N ? board[sq(k)] : '';
        if (here) {
          const n = step(node, code(here));
          if (n && lowest[n] <= top) walk(k + 1, n, true);
          return;
        }
        if (put.length && joined && ends[node] <= top && put.length + (empty ? 0 : 1) > 1) {
          // One letter can make a word both ways. Count it once.
          if (put.length > 1 || across || !hasSide(put[0].i)) plays.push(put.slice());
        }
        if (k >= N || put.length >= hand.length) return;
        for (let n = first[node]; n; n = next[n]) {
          const l = letter[n];
          if (lowest[n] > top || (fits[k] !== null && !(fits[k] >> l & 1))) continue;
          const on = joined || fits[k] !== null || (empty && sq(k) === MIDDLE);
          if (have[l]) { have[l]--; put.push({ i: sq(k), c: String.fromCharCode(97 + l) }); walk(k + 1, n, on); put.pop(); have[l]++; }
          if (blanks) { blanks--; put.push({ i: sq(k), c: String.fromCharCode(65 + l) }); walk(k + 1, n, on); put.pop(); blanks++; }
        }
      };
      const hasSide = (i) => (i % N > 0 && board[i - 1]) || (i % N < N - 1 && board[i + 1]);
      for (let k = 0; k < N; k++) if (k === 0 || !board[sq(k - 1)]) walk(k, 0, false);
    }
  }
  return plays;
}
const canPlay = (board, hand) => everyPlay(board, hand, 3, true).length > 0;

// ---- The computer players ----
const PLAYERS = {
  easy: { name: 'Verdie', top: 0 },
  medium: { name: 'Harlan', top: 1 },
  hard: { name: 'Imogene', top: 2 },
};
const lettersLeft = (hand, put) => { const left = hand.slice(); for (const p of put) left.splice(left.indexOf(p.c < 'a' ? '?' : p.c), 1); return left; };
// What the letters you keep are worth to you next turn: a blank or an S is good, all vowels or none is bad.
function keepWorth(left) {
  let v = 0;
  for (const c of left) v += c === '?' ? 14 : c === 's' ? 4 : c === 'e' ? 1 : c === 'q' || c === 'v' || c === 'j' ? -4 : 0;
  const vowels = left.filter(isVowel).length;
  if (left.length > 1) v -= 2 * Math.abs(vowels - left.length * .43);
  return v - (left.length - new Set(left).size) * 1.5;
}
// pace: the points the person has been making in a turn. random: a function giving 0 to 1.
function choose(board, hand, who, pace, random) {
  const plays = everyPlay(board, hand, PLAYERS[who].top).map((put) => ({ put, total: check(board, put).total }));
  if (!plays.length) return null;
  const best = Math.max(...plays.map((p) => p.total));
  let rate;
  // Hard takes the best word it sees, but like a person it overlooks some.
  if (who === 'hard') rate = (p) => p.total + keepWorth(lettersLeft(hand, p.put)) - (random() < .6 ? 9 : 0);
  else {
    // Easy stays near the person's own pace. Medium looks for a good word but not the best one.
    const aim = who === 'easy' ? Math.min(17, Math.max(7, pace)) : best * (.55 + random() * .25);
    rate = (p) => -Math.abs(p.total - aim) - (p.put.some((q) => q.c < 'a') ? 2 : 0) + random() * 2;
  }
  let pick, high = -Infinity;
  for (const p of plays) { const r = rate(p); if (r > high) { high = r; pick = p; } }
  return pick.put;
}
// The best word most people would know, for the Hint button.
function hint(board, hand) {
  for (const top of [1, 2, 3]) {
    let pick = null;
    for (const put of everyPlay(board, hand, top)) { const total = check(board, put).total - (put.some((p) => p.c < 'a') ? 8 : 0); if (!pick || total > pick.total) pick = { put, total }; }
    if (pick) return pick.put;
  }
  return null;
}

// ---- The bowl of letters ----
const fullBowl = () => COUNTS.flatMap(([c, n]) => Array(n).fill(c));
const takeOne = (bowl, random) => bowl.splice(Math.floor(random() * bowl.length), 1)[0];
// Fills a hand up to seven. A hand never comes out with fewer than two vowels, or two other letters, while the bowl can help it.
function fill(hand, bowl, random) {
  const kept = hand.length;
  while (hand.length < HAND && bowl.length) hand.push(takeOne(bowl, random));
  if (hand.length < 5) return hand;
  for (const want of [isVowel, (c) => c !== '?' && !isVowel(c)]) {
    while (hand.filter((c) => want(c) || c === '?').length < 2) {
      const give = hand.findIndex((c, k) => k >= kept && !want(c)), get = bowl.map((c, k) => (want(c) ? k : -1)).filter((k) => k >= 0);
      if (give < 0 || !get.length) break;
      const k = get[Math.floor(random() * get.length)];
      [hand[give], bowl[k]] = [bowl[k], hand[give]];
    }
  }
  return hand;
}
return { get N() { return N; }, get MIDDLE() { return MIDDLE; }, get MARKS() { return MARKS; }, HAND, TRAYS, setTray, wordThrough, spell, PLAYERS, points, extraFor, unpack, levelOf, show, check, everyPlay, canPlay, choose, hint, lettersLeft, fullBowl, takeOne, fill };
})();
if (typeof module !== 'undefined') module.exports = Rules;
