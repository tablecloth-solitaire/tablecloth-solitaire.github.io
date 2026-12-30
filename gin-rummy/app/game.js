// Draws the game and handles taps, drags and the buttons. The rules and the computer player are in rules.js.
(() => {
const R = Rules;
const SAVE = 'tablecloth-gin-rummy.game.v1', FOUR = 'tablecloth-gin-rummy.fourColors', SORT = 'tablecloth-gin-rummy.sort';
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const $ = (id) => document.getElementById(id);
// Opening a window puts the keyboard on one of its buttons, which can scroll a
// tall window down past its own title. Start every window at the top.
function show(id) { $(id).showModal(); $(id).scrollTop = 0; }
const pip = (s) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + SUITS[s] + '"></use></svg>';
const board = $('board'), deck = $('deck');
const the = (id) => 'the ' + R.nameOf(id);
const pts = (n) => n + (n === 1 ? ' point' : ' points');
const last = (list) => list[list.length - 1];

let game, msg, picked = null, hinted = [], timer = 0;

// Saved in this browser only, so a game is still there after the app is closed.
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const save = () => store(SAVE, JSON.stringify(game));

// A fair whole number from 0 to n - 1, from the browser's own random source.
function below(n) {
  const top = Math.floor(4294967296 / n) * n, box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= top);
  return box[0] % n;
}
const chance = () => below(1e6) / 1e6;
const mine = () => game.turn === 0 && game.phase !== 'over';

/* The cards. There is one element for each, and they stay in the page, so a card can slide from place to place. */

const cards = Array.from({ length: 52 }, (_, id) => {
  const s = R.suitOf(id), el = document.createElement('div');
  el.innerHTML = '<button type="button"><span class="top"><span>' + RANKS[R.rankOf(id)] + '</span>' + pip(s) + '</span><span class="pip">' + pip(s) + '</span></button><div class="back"></div>';
  const button = el.firstChild;
  button.addEventListener('click', () => tap(id));
  deck.before(el);
  return { id, el, button, base: 'card ' + SUITS[s] + (s % 2 ? ' red' : '') };
});

// Works out every size from the room there is, and picks the arrangement that makes the biggest cards: your hand in two rows
// or one, under the piles or (on a wide, short screen) beside them, with the computer's cards in full or slipping out of sight.
let size = null;
function measure() {
  const W = board.clientWidth, H = board.clientHeight;
  const ABOUT = 48, LIFT = 16, CAPTION = 22, ROW = 12, EDGE = 6;
  const fit = (rows, full, side) => {
    const across = side ? (rows === 2 ? (W - 64) / 8 : (W - 104) / 9.9) : (rows === 2 ? (W - 20) / 6 : (W - 60) / 7.9);
    const fixed = (full ? 22 : 10) + ABOUT + LIFT + CAPTION + ROW * (rows - 1) + EDGE;
    const down = (H - fixed) / (1.4 * (side ? rows : rows + 1) + (full ? 0.77 : 0.23));
    return { rows, full, side, fixed, w: Math.floor(Math.max(34, Math.min(across, down, 124))) };
  };
  const ways = [fit(2, true, false), fit(1, true, false)];
  if (W > H * 1.4) ways.push(fit(1, true, true), fit(2, true, true));
  let best = ways[0];
  for (const f of ways) if (f.w > best.w) best = f;
  for (const f of ways.map((x) => fit(x.rows, false, x.side))) if (f.w > best.w * 1.04) best = f;
  const w = best.w, h = Math.round(w * 1.4), cw = Math.round(w * 0.55), ch = Math.round(cw * 1.4), { rows, full, side } = best;
  const top = full ? ch + 22 : Math.round(ch * 0.3) + 8;
  const used = top + ABOUT + LIFT + CAPTION + h * (side ? rows : rows + 1) + ROW * (rows - 1) + EDGE, spare = Math.max(0, H - used);
  const piles = side ? top + ABOUT + LIFT + Math.floor(spare * 0.5) : top + Math.floor(spare * 0.4);
  const about = side ? piles - LIFT - ABOUT : piles + h + CAPTION + Math.floor(spare * 0.35);
  const handX = side ? w * 2 + 44 : 0, deckX = side ? 6 : Math.round(W / 2 - w - 14);
  size = { rows, full, side, W, H, w, h, cw, ch, compTop: full ? 4 : top - 8 - ch, piles, hand: about + ABOUT + LIFT, handX, handW: W - handX, deckX, pileX: deckX + w + (side ? 14 : 28), row: h + ROW };
  board.style.setProperty('--w', w + 'px');
  const lane = size.pileX - deckX;
  $('piles').style.cssText = 'top:' + (piles + h) + 'px;left:' + (deckX - (lane - w) / 2) + 'px;width:' + lane * 2 + 'px';
  $('about').style.cssText = 'top:' + about + 'px;left:' + (handX + 4) + 'px';
  deck.style.cssText = 'left:' + deckX + 'px;top:' + piles + 'px';
  $('slot').style.cssText = 'left:' + size.pileX + 'px;top:' + piles + 'px';
}
const overPiles = (x, y) => (size.side ? x < size.handX : y < size.piles + size.h + 24);

// Puts the sets, the runs and the loose cards into rows without breaking a set or run in two.
// Cards keep to the row they were in where they can, so the hand doesn't jump about when a card comes or goes.
let rowWas = new Map();
function rowsOf(melds, loose, rows) {
  const parts = [];
  for (const m of melds) {
    if (rows === 2 && m.length > 7) { parts.push(m.slice(0, 5), m.slice(5)); } else parts.push(m);
  }
  if (rows === 1) return [parts.concat(loose.length ? [loose] : [])];
  let best = null;
  for (let pick = 0; pick < 1 << parts.length; pick++) {
    const a = parts.filter((_, i) => !(pick >> i & 1)), b = parts.filter((_, i) => pick >> i & 1);
    const count = (x) => x.reduce((n, m) => n + m.length, 0);
    for (let k = 0; k <= loose.length; k++) {
      const na = count(a) + k, nb = count(b) + loose.length - k;
      const cost = Math.max(na, nb) * 100 + (na < nb ? 10 : 0) + pick + (b.length && k ? 5 : 0)
        + 8 * [].concat(...a, loose.slice(0, k)).filter((id) => rowWas.get(id) === 1).length + 8 * [].concat(...b, loose.slice(k)).filter((id) => rowWas.get(id) === 0).length;
      if (!best || cost < best.cost) best = { cost, rows: [a.concat(k ? [loose.slice(0, k)] : []), b.concat(k < loose.length ? [loose.slice(k)] : [])] };
    }
  }
  rowWas = new Map();
  best.rows.forEach((row, i) => [].concat(...row).forEach((id) => rowWas.set(id, i)));
  return best.rows;
}
const bySuit = (a, b) => a - b;
let sorting = load(SORT) === 'suit' ? 'suit' : 'number';

function place(id, x, y, z, kind) {
  const { el, button, base } = cards[id];
  el.className = base + (kind.down ? ' down' : '') + (kind.small ? ' small' : '') + (id === picked ? ' picked' : '') + (hinted.includes(id) ? ' hint' : '') + (kind.fresh ? ' fresh' : '');
  el.style.left = x + 'px';
  el.style.top = (id === picked ? y - 14 : y) + 'px';
  el.style.zIndex = z;
  el.style.transform = '';
  button.disabled = !kind.live;
  button.setAttribute('aria-label', kind.label || '');
  if (kind.hand) button.setAttribute('aria-pressed', String(id === picked)); else button.removeAttribute('aria-pressed');
}
function draw() {
  const g = game, S = size, up = g.phase === 'over';
  const n = g.hands[1].length, gap = Math.min(S.cw * 0.72, (S.W - S.cw - 24) / 10), left = (S.W - S.cw - gap * (n - 1)) / 2;
  (up ? theirOrder() : g.hands[1]).forEach((id, i) => place(id, left + i * gap, S.compTop, i + 1, { down: !up, small: true }));
  g.deck.forEach((id, i) => place(id, S.deckX, S.piles, i + 1, { down: true }));
  g.pile.forEach((id, i) => {
    const top = i === g.pile.length - 1;
    place(id, S.pileX, S.piles, i + 1, { live: top && !up, label: 'Face-up card, ' + the(id) + (top && mine() && R.canTakePile(g) ? '. Take it.' : '') });
  });
  const hand = R.group(g.hands[0]);
  if (sorting === 'suit') hand.loose.sort(bySuit);
  const melds = hand.melds.sort((a, b) => R.byRank(a[0], b[0]));
  const trays = [];
  rowsOf(melds, hand.loose, S.rows).forEach((row, r) => {
    const count = row.reduce((k, m) => k + m.length, 0), space = 16;
    // Cards may overlap inside a group, but the groups themselves stay apart.
    const solid = S.w * row.length + space * (row.length - 1), step = Math.min(S.w + 4, (S.handW - 12 - solid) / Math.max(1, count - row.length));
    let x = S.handX + (S.handW - solid - step * (count - row.length)) / 2;
    const y = S.hand + r * S.row;
    let z = 10;
    row.forEach((part) => {
      const grouped = part !== hand.loose && part.length > 1 && !part.every((id) => hand.loose.includes(id));
      if (grouped) trays.push('<div class="tray" style="left:' + (x - 5) + 'px;top:' + (y - 5) + 'px;width:' + (step * (part.length - 1) + S.w + 10) + 'px;height:' + (S.h + 10) + 'px"></div>');
      part.forEach((id) => {
        place(id, x, y, z++, { hand: true, live: !up, fresh: id === g.drew && g.turn === 0, label: 'Your ' + R.nameOf(id) + (grouped ? ', in a ' + (R.isSet(part) ? 'set' : 'run') : ', loose') });
        x += step;
      });
      x += S.w - step + space;
    });
  });
  $('trays').innerHTML = trays.join('');
  drawPocket(left, gap, n);

  const deckOn = mine() && R.canTakeDeck(g), pileOn = mine() && R.canTakePile(g);
  deck.classList.toggle('ready', deckOn && hinted[0] !== 'pile');
  deck.classList.toggle('hint', hinted[0] === 'deck');
  $('slot').classList.toggle('ready', pileOn && hinted[0] !== 'deck');
  deck.disabled = up;
  deck.setAttribute('aria-label', 'Deck, ' + g.deck.length + ' cards left.' + (deckOn ? ' Take one.' : ''));
  $('left').textContent = g.deck.length + ' left';
  $('loose').innerHTML = hand.points ? 'Loose cards: <strong>' + pts(hand.points) + '</strong>' : 'No loose cards';
  $('sort').textContent = sorting === 'suit' ? 'Sort by number' : 'Sort by suit';
  $('level').textContent = LEVELS[g.level];
  $('me').textContent = g.scores[0];
  $('it').textContent = g.scores[1];

  const first = mine() && R.canPass(g), low = mine() && g.phase === 'discard' ? lowest() : null;
  $('throw').textContent = first ? 'Pass' : 'Throw away';
  $('throw').disabled = !(first || (mine() && picked !== null && R.canDiscard(g, picked)));
  $('knock').textContent = low && low.points === 0 ? 'Gin!' : 'Knock';
  $('knock').disabled = !low || low.points > R.KNOCK;
  $('knock').classList.toggle('glad', !!low && low.points <= R.KNOCK);
  $('hint').disabled = !mine();
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
}
// The computer's cards stand in a gingham pocket. On a short screen they slip out of sight instead, and the pocket goes with them.
function drawPocket(left, gap, n) {
  const S = size, pocket = $('pocket'), tall = Math.round(S.ch * 0.42);
  pocket.hidden = !S.full;
  pocket.style.cssText = 'left:' + (left - 12) + 'px;top:' + (S.compTop + S.ch - tall + 10) + 'px;width:' + (gap * (n - 1) + S.cw + 24) + 'px;height:' + tall + 'px';
}
function theirOrder() {
  const side = game.result.sides ? game.result.sides[1] : R.group(game.hands[1]);
  const shown = [].concat(...side.melds, side.loose);
  return shown.concat(game.hands[1].filter((id) => !shown.includes(id)));
}

/* Your turn */

function say(text) { msg = text; draw(); }
function clear() { picked = null; hinted = []; }
function commit(next, text) {
  clear();
  game = next;
  save();
  say(text);
  if (game.phase === 'over') { timer = setTimeout(showEnd, 1100); return; }
  if (game.turn === 1) timer = setTimeout(computer, 900);
}
// The card that leaves the fewest points when it's thrown away, with those points.
function lowest() {
  let best = null;
  for (const id of game.hands[0]) {
    if (!R.canDiscard(game, id)) continue;
    const n = R.points(R.without(game.hands[0], id));
    if (!best || n < best.points || (n === best.points && R.pointsOf(id) > R.pointsOf(best.id))) best = { id, points: n };
  }
  return best;
}
function drewText(id) {
  const low = lowest();
  const what = 'You took ' + the(id) + '. ';
  if (low.points === 0) return what + 'That’s gin! Press Gin.';
  if (low.points <= R.KNOCK) return what + 'You can knock, or tap a card to throw away.';
  return what + 'Now tap a card to throw away.';
}
function takeDeck() {
  if (!mine()) return;
  if (game.phase === 'first') return say('First, take ' + the(last(game.pile)) + ' or press Pass.');
  if (game.phase === 'discard') return say('You have your card. Tap one in your hand to throw away.');
  const next = R.takeDeck(game);
  game = next;
  commit(next, drewText(next.drew));
}
function takePile() {
  if (!mine()) return;
  if (game.phase === 'discard') return say('You have your card. Tap one in your hand to throw away.');
  if (!R.canTakePile(game)) return say('You both passed on that one. Tap the deck.');
  const next = R.takePile(game);
  game = next;
  commit(next, drewText(next.drew));
}
function tap(id) {
  if (dragged || game.phase === 'over') return;
  if (!mine()) return;
  if (game.pile.includes(id)) return takePile();
  if (!game.hands[0].includes(id)) return;
  if (game.phase === 'first') return say('First, take ' + the(last(game.pile)) + ' or press Pass.');
  if (game.phase === 'draw') return say(R.canTakePile(game) ? 'Take a card first. Tap the deck or the face-up card.' : 'Take a card first. Tap the deck.');
  hinted = [];
  if (picked === id) { picked = null; return say('Tap a card to throw away.'); }
  if (!R.canDiscard(game, id)) { picked = null; return say('You just picked that one up, so it stays for this turn.'); }
  picked = id;
  const n = R.points(R.without(game.hands[0], id));
  say('Throw away ' + the(id) + '? ' + (n === 0 ? 'That’s gin!' : 'That leaves ' + pts(n) + (n <= R.KNOCK ? ', so you could knock.' : '.')));
}
function throwAway(id) {
  // Nothing loose left over is gin, whichever button was pressed.
  if (R.points(R.without(game.hands[0], id)) === 0) return commit(R.knock(game, id), 'Gin!');
  const next = R.discard(game, id);
  commit(next, next.phase === 'over' ? 'Only two cards are left in the deck, so this hand is over.' : 'You threw away ' + the(id) + '.');
}
$('throw').addEventListener('click', () => {
  if (!mine()) return;
  if (R.canPass(game)) return commit(R.pass(game), 'You passed.');
  if (picked !== null && R.canDiscard(game, picked)) throwAway(picked);
});
let knocking = null;
$('knock').addEventListener('click', () => {
  if (!mine() || game.phase !== 'discard') return;
  const low = lowest();
  if (low.points > R.KNOCK) return;
  if (low.points === 0) return throwAway(low.id);
  knocking = picked !== null && R.canKnock(game, picked) ? picked : low.id;
  const n = R.points(R.without(game.hands[0], knocking));
  $('knock-text').textContent = 'You’ll throw away ' + the(knocking) + ' and show your cards, with ' + pts(n) + ' left over. If the computer ends up with ' + n + ' or fewer, it wins the hand instead.';
  show('sure');
});
$('do-knock').addEventListener('click', () => {
  $('sure').close();
  if (knocking !== null && mine() && R.canKnock(game, knocking)) commit(R.knock(game, knocking), 'You knocked.');
  knocking = null;
});
$('sort').addEventListener('click', () => { sorting = sorting === 'suit' ? 'number' : 'suit'; store(SORT, sorting); draw(); });

/* Hints come from the hard player, looking only at what you can see. */

function inside(id, ids) { return R.group(ids).melds.find((m) => m.includes(id)); }
function hint() {
  if (!mine()) return;
  clear();
  const view = R.seen(game, 0), top = last(game.pile);
  if (game.phase !== 'discard') {
    const go = R.chooseDraw(view, 'hard', chance);
    if (go === 'pass') return say('I’d pass. ' + cap(the(top)) + ' doesn’t help you yet.');
    if (go === 'deck') { hinted = ['deck']; return say(R.canTakePile(game) ? 'Take one from the deck. ' + cap(the(top)) + ' doesn’t help you.' : 'Tap the deck for a card.'); }
    const more = game.hands[0].concat(top);
    const keep = game.hands[0].map((id) => R.without(more, id)).sort((a, b) => R.points(a) - R.points(b));
    const low = R.points(keep[0]), with_ = keep.filter((k) => R.points(k) === low).map((k) => inside(top, k)).find(Boolean);
    hinted = ['pile', top];
    return say('Take ' + the(top) + '. ' + (low === 0 ? 'It gives you gin!' : with_ ? (R.isSet(with_) ? 'It makes a set.' : 'It makes a run.') : 'It lets you knock.'));
  }
  const go = R.chooseDiscard(view, 'hard', chance), n = R.points(R.without(game.hands[0], go.id));
  picked = go.id;
  if (n === 0) return say('You have gin! Press Gin.');
  if (go.knock) return say('Throw away ' + the(go.id) + ' and knock, with only ' + pts(n) + ' left over.');
  const friends = R.group(game.hands[0]).loose.some((x) => x !== go.id && (R.rankOf(x) === R.rankOf(go.id) || (R.suitOf(x) === R.suitOf(go.id) && Math.abs(x - go.id) <= 2)));
  say('I’d throw away ' + the(go.id) + '. ' + (friends ? 'You need the others more.' : 'It doesn’t go with anything.'));
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
$('hint').addEventListener('click', hint);

/* The computer's turn. It chooses from R.seen(game, 1), which holds nothing it shouldn't know. */

function yours(before) {
  const top = last(game.pile);
  if (game.phase === 'first') return before + 'Take ' + the(top) + ' if it helps you, or press Pass.';
  if (!R.canTakePile(game)) return before + 'Tap the deck to start.';
  return before + 'Your turn.';
}
let itTook = null;
function computer() {
  if (game.turn !== 1 || game.phase === 'over') return;
  const view = R.seen(game, 1);
  if (game.phase === 'discard') {
    const go = R.chooseDiscard(view, game.level, chance);
    if (go.knock) return commit(R.knock(game, go.id), R.points(R.without(view.hand, go.id)) ? 'The computer knocked.' : 'The computer has gin.');
    const next = R.discard(game, go.id), did = view.took === null ? 'The computer drew a card and threw away ' + the(go.id) + '. ' : 'The computer took ' + the(view.took) + ' and threw away ' + the(go.id) + '. ';
    game = next;
    return commit(next, next.phase === 'over' ? 'Only two cards are left in the deck, so this hand is over.' : yours(did));
  }
  const go = R.chooseDraw(view, game.level, chance);
  if (go === 'pass') { const next = R.pass(game); game = next; return commit(next, next.phase === 'draw' ? yours('You both passed. ') : yours('The computer passed. ')); }
  const top = last(game.pile);
  commit(go === 'pile' ? R.takePile(game) : R.takeDeck(game), go === 'pile' ? 'The computer took ' + the(top) + '.' : 'The computer took a card from the deck.');
}

/* The end of a hand */

const mini = (id, ringed) => '<span class="mini' + (R.suitOf(id) % 2 ? ' red' : '') + ' ' + SUITS[R.suitOf(id)] + (ringed ? ' ringed' : '') + '" role="img" aria-label="' + R.nameOf(id) + '"><b>' + RANKS[R.rankOf(id)] + '</b>' + pip(R.suitOf(id)) + '</span>';
function handHtml(title, side, added, whose) {
  const groups = side.melds.map((m, i) => {
    const extra = added.filter((a) => a.on === i).map((a) => a.id), all = m.concat(extra);
    if (!R.isSet(m)) all.sort((a, b) => a - b);
    return '<div class="group">' + all.map((id) => mini(id, extra.includes(id))).join('') + '</div>';
  });
  const loose = side.loose.length ? '<div class="group loose">' + side.loose.map((id) => mini(id)).join('') + '</div>' : '';
  return '<section><h3>' + title + ' <span>' + (side.points ? pts(side.points) + ' left over' : 'nothing left over') + '</span></h3><div class="groups">' + groups.join('') + loose + '</div>'
    + (added.length ? '<p class="note">' + whose + '</p>' : '') + '</section>';
}
function showEnd() {
  if (game.phase !== 'over' || $('end').open) return;
  const r = game.result, winner = R.champion(game), me = r.winner === 0;
  let title, rows = [], body = '';
  if (r.kind === 'none') {
    title = 'Nobody scores this time';
    body = '<p>The deck ran down to two cards before anyone knocked. You’ll both get new cards.</p>';
  } else {
    const knocker = r.sides[r.by], other = r.sides[1 - r.by], whose = (p) => (p === 0 ? 'Your' : 'The computer’s');
    title = r.kind === 'gin' ? (me ? 'Gin! You win the hand' : 'The computer has gin')
      : r.kind === 'undercut' ? (me ? 'You win the hand!' : 'The computer wins the hand')
      : me ? 'You win the hand!' : 'The computer wins the hand';
    if (r.kind === 'undercut') body += '<p>' + (me ? 'The computer knocked, but you had ' : 'You knocked, but the computer had ') + (r.difference ? 'fewer points' : 'just as few points') + ' left over. That’s called an undercut.</p>';
    else if (r.kind === 'knock') body += '<p>' + (me ? 'You knocked with fewer points left over.' : 'The computer knocked with fewer points left over.') + '</p>';
    else body += '<p>' + (me ? 'All your cards are in sets and runs.' : 'All its cards are in sets and runs.') + '</p>';
    const note = r.by === 0 ? 'The ringed cards came from the computer. They fit your sets and runs, so they don’t count against it.' : 'The ringed cards came from you. They fit its sets and runs, so they don’t count against you.';
    body += handHtml('Your cards', r.sides[0], r.by === 0 ? other.added : [], note) + handHtml('The computer’s cards', r.sides[1], r.by === 1 ? other.added : [], note);
    const big = r.kind === 'undercut' ? r.by : 1 - r.by;
    rows.push([whose(big) + ' leftover points', r.sides[big].points]);
    if (r.kind !== 'gin') rows.push(['Take away ' + (big === 0 ? 'the computer’s' : 'yours'), '− ' + r.sides[1 - big].points]);
    if (r.bonus) rows.push(['Bonus for ' + (r.kind === 'gin' ? 'gin' : 'an undercut'), '+ ' + r.bonus]);
    body += '<dl class="sum">' + rows.map(([a, b]) => '<div><dt>' + a + '</dt><dd>' + b + '</dd></div>').join('') + '<div class="total"><dt>' + (me ? 'You score' : 'The computer scores') + '</dt><dd>' + r.points + '</dd></div></dl>';
    if (winner >= 0) title = winner === 0 ? 'You won the game!' : 'The computer won this game';
  }
  $('end-title').textContent = title;
  $('end-body').innerHTML = body;
  // What this hand added to each score, like 57 + 18 = 75, so it's plain that only the winner's score goes up.
  const sum = (p) => { const add = r.winner === p ? r.points : 0; return (game.scores[p] - add) + ' + ' + add + ' ='; };
  $('end-me-sum').textContent = sum(0);
  $('end-it-sum').textContent = sum(1);
  $('end-me').textContent = game.scores[0];
  $('end-it').textContent = game.scores[1];
  $('end-next').hidden = winner >= 0;
  $('end-new').hidden = winner < 0;
  $('end').classList.toggle('four', four.checked);
  show('end');
}
$('end-next').addEventListener('click', () => { $('end').close(); deal(R.nextHand(game, below)); });
// Esc shouldn't leave a finished hand on the table with nothing to press, so the window comes back.
$('end').addEventListener('close', () => { if (game.phase === 'over') showEnd(); });

function deal(next) {
  clearTimeout(timer);
  clear();
  rowWas = new Map();
  game = next;
  commit(next, game.turn === 0 ? yours('') : 'You dealt, so the computer goes first.');
}
document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { b.closest('dialog').close(); deal(R.newGame(b.dataset.level, below)); }));
$('new').addEventListener('click', () => show('ask'));
$('help-open').addEventListener('click', () => show('help'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* Dragging: a card from your hand onto the pile throws it away, and a card from the deck or pile down to your hand takes it.
   A press that moves less than 8 pixels is still a tap. */

let held = null, dragged = false;
board.addEventListener('pointerdown', (e) => {
  if (e.button || held) return;
  dragged = false;
  if (!mine()) return;
  let id = null, from = null;
  if (deck.contains(e.target)) { if (R.canTakeDeck(game)) { id = last(game.deck); from = 'deck'; } } else {
    const card = cards.find((c) => c.el.contains(e.target));
    if (card && game.hands[0].includes(card.id) && game.phase === 'discard') { id = card.id; from = 'hand'; }
    if (card && card.id === last(game.pile) && R.canTakePile(game)) { id = card.id; from = 'pile'; }
  }
  if (id !== null) held = { id, from, x: e.clientX, y: e.clientY, pointer: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.pointer) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!dragged && Math.hypot(dx, dy) < 8) return;
  const el = cards[held.id].el;
  if (!dragged) { dragged = true; el.classList.add('held'); el.style.zIndex = 500; }
  el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
function letGo(e, cancelled) {
  if (!held || e.pointerId !== held.pointer) return;
  const { id, from } = held;
  held = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; }, 0);
  if (cancelled || !mine()) return draw();
  const box = board.getBoundingClientRect(), there = overPiles(e.clientX - box.left, e.clientY - box.top);
  if (from === 'hand' && there) return R.canDiscard(game, id) ? throwAway(id) : say('You just picked that one up, so it stays for this turn.');
  if (from === 'deck' && !there) return takeDeck();
  if (from === 'pile' && !there) return takePile();
  draw();
}
addEventListener('pointerup', (e) => letGo(e, false));
addEventListener('pointercancel', (e) => letGo(e, true));
deck.addEventListener('click', () => { if (!dragged) takeDeck(); });

const four = $('four');
four.checked = load(FOUR) === 'yes';
const paint = () => board.classList.toggle('four', four.checked);
four.addEventListener('change', () => { store(FOUR, four.checked ? 'yes' : 'no'); paint(); });
paint();

function resume() {
  try {
    const was = JSON.parse(load(SAVE));
    if (R.isWhole(was)) {
      game = was;
      const wait = game.phase === 'over' ? '' : game.turn === 1 ? 'The computer is thinking.' : game.phase === 'discard' ? 'Tap a card to throw away.' : yours('');
      return commit(was, 'Here’s your game. ' + wait);
    }
  } catch (e) { /* unreadable save: deal a new game */ }
  deal(R.newGame('easy', below));
}
measure();
resume();
let was = '';
const refit = () => { const now = board.clientWidth + 'x' + board.clientHeight; if (now === was) return; was = now; measure(); draw(); };
if (window.ResizeObserver) new ResizeObserver(refit).observe(board); else addEventListener('resize', refit);
})();
