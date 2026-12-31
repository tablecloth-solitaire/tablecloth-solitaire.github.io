// Draws the board and the tray, and handles fingers, keys, the buttons and photos. The cutting and joining are in pieces.js.
(() => {
const P = Pieces;
// Every game in the family shares one web address, so these names must stay different from the other games'.
const SAVE = 'tablecloth-jigsaw.game.v1', FAINT = 'tablecloth-jigsaw.faint', EDGES = 'tablecloth-jigsaw.edges';
const $ = (id) => document.getElementById(id), main = $('table'), canvas = $('board'), ctx = canvas.getContext('2d');
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window: play on without saving */ } };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const show = (id) => { if (!$(id).open) $(id).showModal(); $(id).scrollTop = 0; };
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0];
const SMALLEST = 46; // no piece is offered smaller than this many pixels on the screen: about 7 mm, the size of a fingertip

let g = null, picture = null;       // the puzzle, and its picture
let made, sides = [], sprites = []; // the cuts, each piece's outline, each piece drawn
let page = 0, picked = null, held = null, press = null, hint = null, peek = false, aim = null, cursor = null;
let msg = '', job = 0;
const save = () => store(SAVE, JSON.stringify(g));
const left = () => P.count(g) - P.homes(g);

/* Where everything goes. The board and the tray are one drawing, so that a piece can be slid from one to the other. */

let dpr = 1, W = 0, H = 0, B = { x: 0, y: 0, w: 0, h: 0, cw: 1, ch: 1 }, T = { x: 0, y: 0, w: 0, h: 0, cols: 1, rows: 1, k: 1 };
const beside = () => W > H * 1.2; // the tray goes to the right of the board on a wide screen, under it on a tall one
function room(shape) {
  const ratio = P.SHAPES[shape], space = beside() ? [W - Math.max(140, W * .28) - 24, H - 12] : [W - 12, H - Math.max(84, Math.min(150, H * .2)) - 18];
  const w = Math.max(60, Math.min(space[0], space[1] * ratio));
  return [w, w / ratio];
}
const fits = (shape) => P.SIZES[shape].filter(([c, r], n) => { const [w, h] = room(shape); return n < 2 || Math.min(w / c, h / r) >= SMALLEST; });
function fit() {
  W = main.clientWidth; H = main.clientHeight; dpr = Math.min(3, window.devicePixelRatio || 1);
  if (W <= 0 || H <= 0) return;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  if (!g) return;
  const [w, h] = room(g.shape), whole = (x, n) => Math.max(4, Math.floor(x * dpr / n)) / dpr, was = B.cw + ' ' + B.ch + ' ' + dpr;
  B = { cw: whole(w, g.cols), ch: whole(h, g.rows) }; B.w = B.cw * g.cols; B.h = B.ch * g.rows;
  if (beside()) { B.x = 6 + Math.max(0, (W - Math.max(140, W * .28) - 24 - B.w) / 2); B.y = (H - B.h) / 2; T = { x: B.x + B.w + 12, y: Math.max(6, B.y), h: Math.max(B.h, Math.min(H - 12, 240)) }; T.y = (H - T.h) / 2; T.w = W - 6 - T.x; } else {
    // On a tall screen, spare room goes to the tray first, up to three rows of pieces, and then around the board.
    const spare = H - B.h - 18, tray = Math.min(spare, Math.max(84, 3.3 * ideal()));
    B.x = (W - B.w) / 2; B.y = 6 + (spare - tray) / 2; T = { x: 6, y: B.y + B.h + 6 + (spare - tray) / 4, w: W - 12, h: tray };
  }
  B.x = Math.round(B.x * dpr) / dpr; B.y = Math.round(B.y * dpr) / dpr;
  const full = ideal(), size = Math.min(Math.max(56, Math.min(84, full * .68)), T.h - 8, T.w - 8); // the tray shows pieces a little smaller, so that more fit
  T.rows = Math.max(1, Math.floor((T.h - 8) / size)); if ((T.h - 8) / (T.rows + 1) >= 58) T.rows++;
  T.cols = Math.max(1, Math.floor((T.w - 8) / Math.min(size, (T.h - 8) / T.rows)));
  T.sw = (T.w - 8) / T.cols; T.sh = (T.h - 8) / T.rows; T.k = Math.min(1, Math.min(T.sw, T.sh) / full);
  page = Math.min(page, pages() - 1);
  if (was !== B.cw + ' ' + B.ch + ' ' + dpr || !sides.length) cutUp();
  refill(); status(); wake();
}
const ideal = () => Math.max(B.cw, B.ch) * (1 + 2 * P.REACH) * .98 + 4; // how much room a whole piece needs
const per = () => T.cols * T.rows;
const pages = () => Math.max(1, Math.ceil(g.tray.length / per()));
const slot = (n) => [T.x + 4 + (n % T.cols + .5) * T.sw, T.y + 4 + (Math.floor(n / T.cols) + .5) * T.sh];
const inside = (r, x, y, extra = 0) => x >= r.x - extra && y >= r.y - extra && x <= r.x + r.w + extra && y <= r.y + r.h + extra;
const slotAt = (x, y) => (inside(T, x, y) ? Math.min(T.rows - 1, Math.max(0, Math.floor((y - T.y - 4) / T.sh))) * T.cols + Math.min(T.cols - 1, Math.max(0, Math.floor((x - T.x - 4) / T.sw))) + page * per() : -1);
// A gap on this page is filled by the next piece you haven't seen, so the ones you're looking at don't move around.
function refill() {
  const end = (page + 1) * per();
  for (let n = page * per(); n < Math.min(end, g.tray.length); n++) if (g.tray[n] === null) { const next = g.tray.findIndex((x, m) => m >= end && x !== null); if (next < 0) break; g.tray[n] = g.tray.splice(next, 1)[0]; }
  if (g.tray.slice(page * per(), end).every((x) => x === null)) { g.tray = g.tray.filter((x) => x !== null); page = Math.max(0, Math.min(page, pages() - 1)); }
}
function turn(by) {
  g.tray = g.tray.filter((x) => x !== null);
  const n = pages(); page = (page + by + n) % n; cursor = null;
  if (picked !== null && !g.lie[picked]) picked = null;
  hint = null; tell('');
}

/* Drawing the pieces, once each. Moving them around is then only copying. */

let flat = null, edge = 0;
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr)); return c; };
function cutUp() {
  made = P.cuts(g.cols, g.rows, g.seed);
  sides = Array.from({ length: P.count(g) }, (_, i) => P.outline(made, g.cols, g.rows, i, B.cw, B.ch));
  sprites = []; edge = Math.ceil(P.REACH * Math.min(B.cw, B.ch) * dpr + 2) / dpr;
  flat = sheet(B.w, B.h);
  const f = flat.getContext('2d'); f.imageSmoothingQuality = 'high'; f.drawImage(picture, 0, 0, flat.width, flat.height);
}
function sprite(i) {
  if (sprites[i]) return sprites[i];
  const s = sheet(B.cw + 2 * edge, B.ch + 2 * edge), c = s.getContext('2d'), k = Math.max(.8, Math.min(1.5, Math.min(B.cw, B.ch) / 64));
  c.scale(dpr, dpr); c.translate(edge, edge); c.lineJoin = 'round';
  const line = (dx, dy, color, width) => { c.save(); c.translate(dx, dy); c.beginPath(); P.trace(c, sides[i]); c.strokeStyle = color; c.lineWidth = width; c.stroke(); c.restore(); };
  c.beginPath(); P.trace(c, sides[i]); c.fill(); c.strokeStyle = '#000'; c.lineWidth = .7; c.stroke();
  c.globalCompositeOperation = 'source-atop';
  // A hair of overlap at the outside, so that the picture's own rim has no dark line.
  c.drawImage(flat, -(i % g.cols) * B.cw, -Math.floor(i / g.cols) * B.ch, B.w, B.h);
  line(1.1 * k, 1.1 * k, 'rgba(255,255,255,.5)', 1.5 * k); line(-1.1 * k, -1.1 * k, 'rgba(0,0,0,.42)', 1.5 * k); line(0, 0, 'rgba(0,0,0,.4)', .9);
  return (sprites[i] = s);
}

/* What's showing */

const moves = new Map(), glow = new Map(); // pieces on their way somewhere, and pieces that just went home
let asked = false;
const wake = () => { if (!asked) { asked = true; requestAnimationFrame(paint); } };
// Where the middle of a piece is, and how big it's drawn.
function rest(i) {
  if (g.lie[i]) { const [a, b] = P.middle(g, i); return { x: B.x + a * B.cw, y: B.y + b * B.ch, s: 1 }; }
  const n = g.tray.indexOf(i) - page * per();
  if (n < 0 || n >= per()) return null;
  const [x, y] = slot(n); return { x, y, s: T.k * (picked === i ? 1.1 : 1) };
}
function pose(i, now) {
  if (held && held.set.includes(i)) {
    const c = i % g.cols - held.i % g.cols, r = Math.floor(i / g.cols) - Math.floor(held.i / g.cols), t = calm() ? 1 : Math.max(0, Math.min(1, (now - held.since) / 130));
    if (t < 1) wake();
    return { x: held.x - held.gx + c * B.cw, y: held.y - held.gy - held.lift * t + r * B.ch, s: held.from + (1 - held.from) * t };
  }
  const to = rest(i), m = moves.get(i);
  if (!m || !to) return to;
  const t = Math.max(0, (now - m.since) / 170);
  if (t >= 1) { moves.delete(i); return to; }
  wake(); const e = 1 - (1 - t) ** 3;
  return { x: m.x + (to.x - m.x) * e, y: m.y + (to.y - m.y) * e, s: m.s + (to.s - m.s) * e };
}
function stamp(i, p) { const w = (B.cw + 2 * edge) * p.s, h = (B.ch + 2 * edge) * p.s; ctx.drawImage(sprite(i), p.x - w / 2, p.y - h / 2, w, h); }
function ring(i, p, color, width) { ctx.save(); ctx.translate(p.x - B.cw * p.s / 2, p.y - B.ch * p.s / 2); ctx.scale(p.s, p.s); ctx.beginPath(); P.trace(ctx, sides[i]); ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.lineWidth = width / p.s; ctx.stroke(); ctx.restore(); }
const mark = (i, p) => { ring(i, p, '#12283A', 9); ring(i, p, '#FFD25E', 5); };
function panel(r, pad, round, color) { ctx.beginPath(); ctx.fillStyle = color; if (ctx.roundRect) ctx.roundRect(r.x - pad, r.y - pad, r.w + 2 * pad, r.h + 2 * pad, round); else ctx.rect(r.x - pad, r.y - pad, r.w + 2 * pad, r.h + 2 * pad); ctx.fill(); }
const shade = (on, far = 0) => { ctx.shadowColor = on ? 'rgba(6,22,33,.6)' : 'transparent'; ctx.shadowBlur = on ? (4 + far) * dpr : 0; ctx.shadowOffsetY = on ? (2 + far) * dpr : 0; };
function paint(now = performance.now()) {
  asked = false;
  if (!g || !flat || !W) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.imageSmoothingQuality = 'high';
  panel(T, 0, 12, '#C9DBE6'); panel(B, 5, 6, '#0F2E42'); panel(B, 0, 0, '#FFFBF0');
  if (peek) { ctx.drawImage(flat, B.x, B.y, B.w, B.h); }
  else {
    if ($('faint').checked) { ctx.globalAlpha = .3; ctx.drawImage(flat, B.x, B.y, B.w, B.h); ctx.globalAlpha = 1; }
    for (const i of Object.keys(g.lie).map(Number)) if (P.isHome(g, i)) {
      stamp(i, pose(i, now));
      const t = glow.has(i) ? (now - glow.get(i)) / 600 : 1;
      if (t < 1) wake(); else glow.delete(i);
    }
    for (const [i, since] of glow) ring(i, rest(i), `rgba(255,210,94,${1 - (now - since) / 600})`, 5);
    if (hint !== null && !P.isHome(g, hint)) { const p = { x: B.x + (hint % g.cols + .5) * B.cw, y: B.y + (Math.floor(hint / g.cols) + .5) * B.ch, s: 1 }; ctx.save(); ctx.translate(p.x - B.cw / 2, p.y - B.ch / 2); ctx.beginPath(); P.trace(ctx, sides[hint]); ctx.fillStyle = 'rgba(255,210,94,.75)'; ctx.fill(); ctx.restore(); mark(hint, p); }
    for (const i of g.top) if (!held || !held.set.includes(i)) { const p = pose(i, now); if (picked !== null && P.mates(g, picked).includes(i)) mark(i, p); shade(true); stamp(i, p); shade(false); }
  }
  for (let n = page * per(); n < Math.min(g.tray.length, (page + 1) * per()); n++) {
    const i = g.tray[n]; if (i === null || (held && held.i === i)) continue;
    const p = pose(i, now); if (picked === i) mark(i, p); stamp(i, p);
    if (cursor === n && document.activeElement === canvas && picked === null) { ctx.strokeStyle = '#12283A'; ctx.lineWidth = 3; ctx.strokeRect(slot(n - page * per())[0] - T.sw / 2 + 2, slot(n - page * per())[1] - T.sh / 2 + 2, T.sw - 4, T.sh - 4); }
  }
  if (aim && picked !== null) { ctx.strokeStyle = '#12283A'; ctx.lineWidth = 7; ctx.strokeRect(B.x + aim[0] * B.cw, B.y + aim[1] * B.ch, B.cw, B.ch); ctx.strokeStyle = '#FFD25E'; ctx.lineWidth = 3; ctx.strokeRect(B.x + aim[0] * B.cw, B.y + aim[1] * B.ch, B.cw, B.ch); }
  if (held) { shade(true, 8); for (const i of held.set) stamp(i, pose(i, now)); shade(false); }
}
// The words under the tray. With nothing else to say, how many pieces are in it.
function tell(text) { msg = text; status(); wake(); }
function status() {
  if (!g) return;
  const n = g.tray.filter((x) => x !== null).length, last = P.done(g), many = pages() > 1, from = page * per();
  const text = msg || (last ? 'All done!' : !n ? 'The tray’s empty. The last pieces are on the board.' : many ? `Pieces ${from + 1} to ${Math.min(n, from + per())} of ${n}` : n === 1 ? 'One piece in the tray' : `${n} pieces in the tray`);
  if ($('msg').textContent !== text) $('msg').textContent = text;
  $('level').textContent = last ? `${P.count(g)} pieces, all done` : `${P.homes(g)} of ${P.count(g)} pieces done`;
  $('back').disabled = $('next').disabled = !many;
  $('tidy').disabled = !P.strays(g).length; $('hint').disabled = last;
  $('peek').setAttribute('aria-pressed', String(peek));
  canvas.setAttribute('aria-label', `Jigsaw puzzle: ${name()}. ${$('level').textContent}. ${n} in the tray.`);
}

/* Putting pieces down */

const from = (i) => { const p = pose(i, performance.now()); return p && { x: p.x, y: p.y, s: p.s }; };
function glide(list, starts) { if (calm()) return; const since = performance.now(); list.forEach((i, n) => { if (starts[n]) moves.set(i, { ...starts[n], since }); }); wake(); }
// Puts piece i down with its middle at x, y on the screen. tol is how close is close enough, in pieces.
function place(i, x, y, tol) {
  const set = P.mates(g, i), starts = set.map(from), c = i % g.cols, r = Math.floor(i / g.cols), inTray = !g.lie[i];
  let d = [(x - B.x) / B.cw - c - .5, (y - B.y) / B.ch - r - .5];
  // Nothing ends up off the board: the middle of every piece stays on it.
  const cs = set.map((j) => j % g.cols + .5), rs = set.map((j) => Math.floor(j / g.cols) + .5);
  d = [Math.min(g.cols - .15 - Math.max(...cs), Math.max(.15 - Math.min(...cs), d[0])), Math.min(g.rows - .15 - Math.max(...rs), Math.max(.15 - Math.min(...rs), d[1]))];
  held = null; picked = null; hint = null; aim = null;
  const how = P.put(g, i, d, tol);
  if (inTray) refill();
  glide(set, starts); save();
  if (how === 'home') {
    const since = performance.now(); if (!calm()) set.forEach((j) => glow.set(j, since));
    if (P.done(g)) return finish();
    return tell((set.length > 1 ? 'They all fit! ' : 'That fits! ') + left() + ' to go.');
  }
  tell(how === 'join' ? 'Those go together. Move them as one.' : set.length > 1 ? 'They don’t go there, but they can wait.' : 'It doesn’t go there, but it can wait.');
}
const reach = () => Math.min(.48, Math.max(.38, 24 / Math.min(B.cw, B.ch))); // how close a dropped piece has to be
function finish() {
  tell(''); const now = ++job;
  $('end-text').textContent = `You put all ${P.count(g)} pieces together.`;
  const more = fits(g.shape).find(([c, r]) => c * r > P.count(g)); $('end-more').hidden = !more;
  if (more) { $('end-more').textContent = `Do it again with ${more[0] * more[1]} pieces`; $('end-more').onclick = () => { $('end').close(); begin(g.pic, g.shape, more[0], more[1]); }; }
  setTimeout(() => { if (now === job && !document.querySelector('dialog[open]')) show('end'); }, calm() ? 0 : 900);
}

/* Fingers and the mouse. Slide a piece, or tap it and then tap where it goes. */

function looseAt(x, y) {
  // The one on top wins. A little outside a piece still counts, because fingers are wide.
  for (const extra of [0, .18]) for (const i of g.top.slice().reverse()) { const p = rest(i); if (Math.abs(x - p.x) <= B.cw * (.5 + extra) && Math.abs(y - p.y) <= B.ch * (.5 + extra)) return i; }
  return null;
}
const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
canvas.addEventListener('pointerdown', (e) => {
  if (press || e.button || !g) return;
  const [x, y] = point(e), n = slotAt(x, y);
  const i = peek ? null : n >= 0 ? g.tray[n] ?? null : inside(B, x, y, 12) ? looseAt(x, y) : null;
  press = { i, x, y, id: e.pointerId, finger: e.pointerType !== 'mouse' };
  aim = null; cursor = null;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the finger has already gone */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (!press || e.pointerId !== press.id) return;
  const [x, y] = point(e);
  if (!held) {
    if (press.i === null || Math.hypot(x - press.x, y - press.y) < (press.finger ? 8 : 4)) return;
    const i = press.i, p = from(i), onBoard = !!g.lie[i], small = Math.min(B.cw, B.ch);
    // Under a finger, the piece floats a little higher, so that it can be seen. The smaller the piece, the higher.
    held = { i, set: P.mates(g, i), x, y, gx: onBoard ? press.x - p.x : 0, gy: onBoard ? press.y - p.y : 0, lift: press.finger ? Math.max(0, Math.min(44, 74 - small * .55)) : 0, from: p.s, since: performance.now() };
    picked = null; if (hint !== i) hint = null;
  }
  held.x = x; held.y = y; wake();
});
function letGo(e, cancelled) {
  if (!press || e.pointerId !== press.id) return;
  const { i, x, y } = press; press = null;
  if (!held) { if (!cancelled) tap(x, y, i); return; }
  if (!cancelled) [held.x, held.y] = point(e);
  const h = held, px = h.x - h.gx, py = h.y - h.gy - h.lift, starts = h.set.map(from), home = () => { held = null; glide(h.set, starts); wake(); };
  if (cancelled) return home();
  // A piece just past the rim still counts as on the board, unless the finger is over the tray.
  if (inside(B, px, py, slotAt(h.x, h.y) >= 0 ? 0 : Math.min(B.cw, B.ch) * .4)) return place(i, px, py, reach());
  const n = slotAt(px, py) >= 0 ? slotAt(px, py) : slotAt(h.x, h.y);
  if (n >= 0) {
    if (h.set.length > 1) { home(); return tell('Joined pieces stay on the board.'); }
    if (!g.lie[i]) { const at = g.tray.indexOf(i); if (n < g.tray.length && n !== at) [g.tray[at], g.tray[n]] = [g.tray[n], g.tray[at]]; } else P.back(g, i, n);
    refill(); save(); home(); return tell('');
  }
  home();
}
canvas.addEventListener('pointerup', (e) => letGo(e, false));
canvas.addEventListener('pointercancel', (e) => letGo(e, true));
canvas.addEventListener('lostpointercapture', (e) => letGo(e, true));
// Without this, holding a finger still on an iPhone brings up its magnifying glass.
canvas.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function choose(i) { picked = i; hint = null; tell('Now tap where it goes, or slide it there.'); }
function tap(x, y, i) {
  if (peek) return look(false);
  if (picked !== null) {
    if (i !== null && P.mates(g, picked).includes(i)) { picked = null; hint = null; return tell(''); }
    if (inside(B, x, y, 8)) return place(picked, x, y, .62);
    if (i !== null) return choose(i);
    if (inside(T, x, y) && P.back(g, picked)) { picked = null; refill(); save(); }
    else picked = null;
    hint = null; return tell('');
  }
  if (i !== null) return choose(i);
  hint = null; tell('');
}

/* The buttons */

function look(on) { peek = on; picked = null; hint = null; tell(on ? 'This is the finished picture. Tap to go back.' : ''); }
function help() {
  if (!g || P.done(g)) return;
  if (peek) look(false);
  const here = g.tray.slice(page * per(), (page + 1) * per()).filter((i) => i !== null);
  // Turn to the page with the piece on it, so it's always in sight.
  const i = picked ?? P.advise(g, here), at = g.tray.indexOf(i);
  if (at >= 0) page = Math.floor(at / per());
  picked = i; hint = i;
  tell(P.mates(g, i).length > 1 ? 'The marked pieces go in the yellow spot.' : 'The marked piece goes in the yellow spot.');
}
function tidy() {
  if (peek) look(false);
  const list = P.strays(g), starts = list.map(from), n = P.tidy(g); picked = hint = null;
  if (!n) return; refill(); glide(list, starts); save(); tell(n === 1 ? 'That one’s back in the tray.' : `${n} pieces are back in the tray.`);
}
$('peek').addEventListener('click', () => look(!peek));
$('hint').addEventListener('click', help);
$('tidy').addEventListener('click', tidy);
$('back').addEventListener('click', () => turn(-1));
$('next').addEventListener('click', () => turn(1));
$('help-open').addEventListener('click', () => show('help'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
// The switches show in more than one window, so each pair is kept the same.
for (const [key, id] of [[FAINT, 'faint'], [EDGES, 'edges']]) {
  const boxes = document.querySelectorAll('[data-switch=' + id + ']'), was = load(key);
  boxes.forEach((x) => { x.checked = was !== 'no'; x.addEventListener('change', () => { boxes.forEach((y) => { y.checked = x.checked; }); store(key, x.checked ? 'yes' : 'no'); if (id === 'edges' && g) sort(); wake(); }); });
}
function sort() {
  const all = g.tray.filter((i) => i !== null), rim = (i) => P.beside(g, i).length < 4;
  g.tray = $('edges').checked ? [...all.filter(rim), ...all.filter((i) => !rim(i))] : P.shuffle(all, () => chance() / 4294967296);
  page = 0; picked = hint = null; save(); tell('');
}

/* Pictures */

const name = () => (g.pic.startsWith('photo:') ? 'your photo' : (Pictures.list.find((p) => p.id === g.pic) || {}).name || 'a picture');
const open = (src) => new Promise((yes, no) => { const m = new Image(); m.onload = () => yes(m); m.onerror = () => no(new Error('no picture')); m.src = src; });
async function fetchPicture(pic) {
  if (!pic.startsWith('photo:')) return open(Pictures.src(pic));
  const p = await Photos.find(+pic.slice(6)); if (!p) throw new Error('no photo');
  return open(Photos.url(p));
}
function lay(next, image) {
  g = next; picture = image; page = 0; picked = held = press = hint = aim = cursor = null; peek = false; moves.clear(); glow.clear(); sides = []; msg = ''; job++;
  fit(); save();
}
async function begin(pic, shape, cols, rows) {
  const now = ++job;
  try { const image = await fetchPicture(pic); if (now === job) lay(P.start(pic, shape, cols, rows, chance(), $('edges').checked), image); return true; } catch (e) { if (now === job && g) tell('That picture didn’t open. Try another one.'); return false; }
}

// Choosing a picture, then how many pieces
function tile(src, label, act) {
  const b = document.createElement('button'), m = document.createElement('img'), s = document.createElement('span');
  b.type = 'button'; b.className = 'tile'; m.src = src; m.alt = ''; m.loading = 'lazy'; s.textContent = label; b.append(m, s); b.addEventListener('click', act); return b;
}
for (const p of Pictures.list) $('pictures').append(tile(Pictures.small(p.id), p.name, () => sizes(p.id, p.shape, p.name, 'Photo by ' + p.by + '.')));
async function shelf() {
  const list = await Photos.all(), box = $('photos');
  $('mine').hidden = !list.length; box.textContent = '';
  list.forEach((p, n) => {
    const d = document.createElement('div'), what = 'Photo ' + (list.length - n), here = g && g.pic === 'photo:' + p.id && !P.done(g);
    d.append(tile(Photos.url(p), what, () => sizes('photo:' + p.id, p.shape, what)));
    const r = document.createElement('button'); r.type = 'button'; r.className = 'plain remove'; r.textContent = here ? 'On the table' : 'Remove'; r.disabled = here;
    r.setAttribute('aria-label', here ? what + ' is on the table now' : 'Remove ' + what);
    r.addEventListener('click', async () => {
      if (!r.dataset.sure) { r.dataset.sure = 'yes'; r.textContent = 'Tap again'; r.setAttribute('aria-label', 'Tap again to remove ' + what); return; }
      await Photos.remove(p.id); await shelf(); $('pick-title').focus();
    });
    d.append(r); box.append(d);
  });
}
function choosePicture() { $('photo-note').textContent = ''; shelf(); $('clears').hidden = !g || P.done(g) || !Object.keys(g.lie).length; $('keep').textContent = g && P.done(g) ? 'Back to the board' : 'Keep doing this one'; show('pick'); }
const feel = (px) => (px >= 88 ? 'Very big pieces' : px >= 68 ? 'Big pieces' : px >= 50 ? 'Medium pieces' : 'Small pieces');
function sizes(pic, shape, what, about = '') {
  $('size-title').textContent = what; $('size-about').textContent = about; $('size-about').hidden = !about;
  const box = $('sizes'), offer = fits(shape), [w, h] = room(shape); box.textContent = '';
  for (const [c, r] of offer) {
    const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.className = 'plain'; b.textContent = c * r + ' pieces'; b.dataset.size = c + 'x' + r; s.textContent = feel(Math.min(w / c, h / r)); b.append(s);
    b.addEventListener('click', () => { $('size').close(); if ($('pick').open) $('pick').close(); begin(pic, shape, c, r); }); box.append(b);
  }
  $('size-more').hidden = offer.length === P.SIZES[shape].length; show('size');
}
$('new').addEventListener('click', choosePicture);
$('end-other').addEventListener('click', () => { $('end').close(); choosePicture(); });

/* The player's own photo: pick it, slide it into the frame, keep it on this device. */

let crop = null;
const view = $('crop-view'), frame = () => { const { m, shape, zoom } = crop, ratio = P.SHAPES[shape], w = Math.min(m.naturalWidth, m.naturalHeight * ratio) / zoom; return { w, h: w / ratio }; };
function drawCrop() {
  const { m, shape } = crop, f = frame(), ratio = P.SHAPES[shape];
  crop.x = Math.min(m.naturalWidth - f.w, Math.max(0, crop.x)); crop.y = Math.min(m.naturalHeight - f.h, Math.max(0, crop.y));
  view.width = Math.round(ratio >= 1 ? 800 : 800 * ratio); view.height = Math.round(view.width / ratio); view.style.aspectRatio = view.width + ' / ' + view.height;
  view.classList.toggle('tall', ratio < 1);
  const c = view.getContext('2d'); c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, view.width, view.height); c.drawImage(m, crop.x, crop.y, f.w, f.h, 0, 0, view.width, view.height);
  document.querySelectorAll('[data-shape]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shape === shape)));
  $('farther').disabled = crop.zoom <= 1; $('closer').disabled = crop.zoom >= 4;
}
function reframe(change) { const f = frame(), mx = crop.x + f.w / 2, my = crop.y + f.h / 2; Object.assign(crop, change); const n = frame(); crop.x = mx - n.w / 2; crop.y = my - n.h / 2; drawCrop(); }
$('file').addEventListener('change', async () => {
  const file = $('file').files[0]; $('file').value = ''; if (!file) return;
  $('photo-note').textContent = 'Opening your photo…';
  const src = URL.createObjectURL(file);
  try {
    const m = await open(src), ratio = m.naturalWidth / m.naturalHeight; if (!(ratio > 0)) throw new Error('empty');
    const shape = Object.keys(P.SHAPES).sort((a, b) => Math.abs(Math.log(P.SHAPES[a] / ratio)) - Math.abs(Math.log(P.SHAPES[b] / ratio)))[0];
    crop = { m, src, shape, zoom: 1, x: 0, y: 0 }; const f = frame(); crop.x = (m.naturalWidth - f.w) / 2; crop.y = (m.naturalHeight - f.h) / 2;
    $('photo-note').textContent = ''; drawCrop(); show('crop');
  } catch (e) { URL.revokeObjectURL(src); $('photo-note').textContent = 'That file didn’t open as a picture. Try another one.'; }
});
$('own').addEventListener('click', () => $('file').click());
document.querySelectorAll('[data-shape]').forEach((b) => b.addEventListener('click', () => reframe({ shape: b.dataset.shape })));
$('closer').addEventListener('click', () => reframe({ zoom: Math.min(4, crop.zoom * 1.25) }));
$('farther').addEventListener('click', () => reframe({ zoom: Math.max(1, crop.zoom / 1.25) }));
let slide = null;
view.addEventListener('pointerdown', (e) => { if (!slide) { slide = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { view.setPointerCapture(e.pointerId); } catch (err) { /* gone already */ } } });
view.addEventListener('pointermove', (e) => { if (!slide || e.pointerId !== slide.id) return; const k = frame().w / view.getBoundingClientRect().width; crop.x -= (e.clientX - slide.x) * k; crop.y -= (e.clientY - slide.y) * k; slide.x = e.clientX; slide.y = e.clientY; drawCrop(); });
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, (e) => { if (slide && e.pointerId === slide.id) slide = null; });
view.addEventListener('keydown', (e) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!s) return; e.preventDefault(); const f = frame(); crop.x += s[0] * f.w * .05; crop.y += s[1] * f.h * .05; drawCrop(); });
$('crop').addEventListener('close', () => { if (crop) URL.revokeObjectURL(crop.src); crop = null; slide = null; });
$('use').addEventListener('click', async () => {
  if (!crop || $('use').disabled) return; $('use').disabled = true;
  try {
    // A smaller copy is plenty for a puzzle, and it leaves out where and when the photo was taken.
    const f = frame(), k = Math.min(1, 1400 / Math.max(f.w, f.h)), c = document.createElement('canvas'), shape = crop.shape; c.width = Math.max(1, Math.round(f.w * k)); c.height = Math.max(1, Math.round(f.h * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(crop.m, crop.x, crop.y, f.w, f.h, 0, 0, c.width, c.height);
    const blob = await new Promise((yes, no) => c.toBlob((b) => (b ? yes(b) : no(new Error('no copy'))), 'image/jpeg', .88)), { id, saved } = await Photos.add(shape, blob);
    $('crop').close(); await shelf(); sizes('photo:' + id, shape, 'Your photo', saved ? 'It’s saved on this device, so you can do it again any time.' : 'This browser won’t save photos, so it’s only here until you close the game.');
  } catch (e) { $('crop').close(); $('photo-note').textContent = 'That photo didn’t work. Try another one.'; }
  $('use').disabled = false;
});

/* A keyboard works too: arrows choose a piece, Enter picks it up, arrows aim it, Enter puts it down. Escape lets go. */

canvas.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !g) return;
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], go = e.key === 'Enter' || e.key === ' ';
  if (!step && !go && e.key !== 'Escape') return;
  e.preventDefault(); if (peek) return look(false);
  if (e.key === 'Escape') { picked = hint = aim = null; return tell(''); }
  if (picked !== null) {
    if (!aim) { aim = hint !== null ? [hint % g.cols, Math.floor(hint / g.cols)] : [Math.floor(g.cols / 2), Math.floor(g.rows / 2)]; if (step) return wake(); }
    if (step) { aim = [Math.max(0, Math.min(g.cols - 1, aim[0] + step[0])), Math.max(0, Math.min(g.rows - 1, aim[1] + step[1]))]; return wake(); }
    return place(picked, B.x + (aim[0] + .5) * B.cw, B.y + (aim[1] + .5) * B.ch, .1);
  }
  const lo = page * per(), hi = Math.min(g.tray.length, lo + per()) - 1;
  if (go) {
    const i = cursor === null ? undefined : g.tray[cursor]; if (i === undefined || i === null) { if (g.top.length && hi < lo) { choose(g.top[g.top.length - 1]); aim = [0, 0]; } else { cursor = lo; wake(); } return; }
    choose(i); aim = [Math.floor(g.cols / 2), Math.floor(g.rows / 2)]; return tell('Arrows aim it, Enter puts it down.');
  }
  if (cursor === null || cursor < lo || cursor > hi) cursor = lo;
  else { const to = cursor + step[0] + step[1] * T.cols; if (to > hi || to < lo) { if (pages() > 1) { turn(to > hi ? 1 : -1); cursor = page * per(); } } else cursor = to; }
  wake();
});
canvas.addEventListener('blur', wake);
canvas.addEventListener('focus', wake);

/* Carrying on where you left off */

async function resume() {
  let old = null; try { old = JSON.parse(load(SAVE)); } catch (e) { /* unreadable save */ }
  if (old && P.sound(old)) {
    const now = ++job;
    try { const image = await fetchPicture(old.pic); if (now !== job) return; lay(old, image); return tell(P.done(g) ? '' : P.homes(g) || g.top.length ? 'Here’s your puzzle, just as you left it.' : ''); } catch (e) { if (now !== job) return; }
  }
  const first = Pictures.list[0], ok = await begin(first.id, first.shape, ...P.SIZES[first.shape][0]);
  if (!ok) { $('msg').textContent = 'The pictures didn’t open. Try again online.'; return; }
  tell(old && /^photo:/.test(old.pic) ? 'Your photo isn’t here anymore. Here’s another one.' : 'Slide a piece to its place on the board.');
}
fit();
resume();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fit()).observe(main); else addEventListener('resize', fit);
})();
