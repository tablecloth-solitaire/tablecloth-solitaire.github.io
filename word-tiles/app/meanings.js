// What words mean. The meanings are in meanings-text.js, fetched once the game is up, so the game itself opens fast.
const Meanings = (() => {
const FILE = 'app/meanings-text.js';
const KEEP = 'tablecloth-word-tiles-meanings-2'; // the same name as in sw.js. Change both when meanings-text.js changes.
let text = null, wait = null;
// Puts the meanings by on this device, so they work offline and aren't fetched again with each update.
function keep() {
  if (typeof MEANINGS === 'string' || typeof caches === 'undefined') return;
  caches.open(KEEP).then((c) => c.match(FILE).then((hit) => hit || c.add(new Request(FILE, { cache: 'reload' })))).catch(() => { /* offline or no room: try next time */ });
}
// Fetches the meanings, once. Afterwards the offline copy has them.
function ready() {
  if (text !== null) return Promise.resolve(true);
  if (typeof MEANINGS === 'string') { text = '\n' + MEANINGS + '\n'; return Promise.resolve(true); }
  if (!wait) wait = new Promise((done) => {
    const s = document.createElement('script');
    s.src = FILE;
    s.onload = () => { wait = null; text = typeof MEANINGS === 'string' ? '\n' + MEANINGS + '\n' : null; done(text !== null); };
    s.onerror = () => { wait = null; s.remove(); done(false); };
    document.head.append(s);
  });
  return wait;
}
function own(word) {
  const at = text.indexOf('\n' + word + '\t');
  if (at < 0) return null;
  const from = at + word.length + 2;
  return text.slice(from, text.indexOf('\n', from));
}
const VOWEL = /[aeiou]/;
// The plainer words that this one could come from: PIRNS from PIRN, SWANKIEST from SWANKY, HOPPED from HOP.
function roots(w) {
  const out = [], add = (r) => { if (r.length > 1 && r !== w && !out.includes(r)) out.push(r); };
  const stem = (r, y) => { // r is the word with its ending taken off
    if (y && r.endsWith('i')) add(r.slice(0, -1) + 'y');
    if (/([bdfgklmnprstvz])\1$/.test(r)) { add(r); add(r.slice(0, -1)); return; }
    if (r.length > 2 && /[^aeiou][aeiou][bcdgklmnprstvz]$/.test(r)) { add(r + 'e'); add(r); } else { add(r); add(r + 'e'); }
  };
  if (/ies$/.test(w)) { add(w.slice(0, -3) + 'y'); add(w.slice(0, -1)); add(w.slice(0, -2)); }
  else if (/(s|x|z|ch|sh|o)es$/.test(w)) { add(w.slice(0, -2)); add(w.slice(0, -1)); if (/([sz])\1es$/.test(w)) add(w.slice(0, -3)); }
  else if (/ves$/.test(w)) { add(w.slice(0, -1)); add(w.slice(0, -3) + 'f'); add(w.slice(0, -3) + 'fe'); }
  else if (/[^s]s$/.test(w)) add(w.slice(0, -1));
  if (/ings$/.test(w)) add(w.slice(0, -1));
  for (const end of ['ing', 'ings', 'ed', 'er', 'ers', 'est', 'or', 'ors']) {
    const r = w.slice(0, -end.length);
    if (w.endsWith(end) && r.length > 1 && (VOWEL.test(r) || r.includes('y'))) stem(r, true);
  }
  if (/ly$/.test(w)) { const r = w.slice(0, -2); if (/i$/.test(r)) add(r.slice(0, -1) + 'y'); add(r); add(r + 'le'); add(r + 'l'); }
  if (/ness(es)?$/.test(w)) { const r = w.replace(/ness(es)?$/, ''); if (/i$/.test(r)) add(r.slice(0, -1) + 'y'); add(r); }
  if (/(less|like|ful|fuls|ish|y|able|ment|ments|ship|ships|hood|hoods|ism|isms|ist|ists)$/.test(w)) { const r = w.replace(/(less|like|fuls?|ish|y|able|ments?|ships?|hoods?|isms?|ists?)$/, ''); if (r.length > 2) stem(r, true); }
  // British spellings, and older ones
  if (/is(e|es|ed|ing|er|ers|ation|ations)$/.test(w)) add(w.replace(/is(e|es|ed|ing|er|ers|ation|ations)$/, 'iz$1'));
  if (/yse/.test(w)) add(w.replace('yse', 'yze'));
  if (/our/.test(w)) add(w.replace('our', 'or'));
  if (/[ao]e/.test(w)) add(w.replace(/[ao]e/, 'e'));
  if (/tre(s|d)?$/.test(w)) add(w.replace(/tre(s|d)?$/, 'ter$1'));
  if (/ll/.test(w)) add(w.replace('ll', 'l'));
  return out;
}
// Gives { from: the word it comes from or '', text } or null.
function find(word) {
  if (text === null) return null;
  let line = own(word), from = '';
  const seen = new Set([word]);
  let round = [word];
  for (let deep = 0; line === null && deep < 3; deep++) {
    const next = [];
    for (const w of round) for (const r of roots(w)) {
      if (seen.has(r) || (deep && r.length < 4)) continue;
      seen.add(r); next.push(r);
      if (line === null) { line = own(r); if (line !== null) from = r; }
    }
    round = next;
  }
  if (line === null) return null;
  if (line[0] === '>') { // points to another word, like WENT to GO
    from = line.slice(1); line = own(from);
    if (line === null || line[0] === '>') return null;
  }
  return { from, text: line };
}
return { ready, keep, find, roots };
})();
