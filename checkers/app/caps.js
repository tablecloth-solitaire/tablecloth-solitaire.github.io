// The pieces: bottle caps, red and cream. A king is two caps stacked, with a crown on top. Drawn by hand in a 100 by 100 box.
const Caps = (() => {
const INK = '#12283A', TEETH = 21;
const LOOK = { 1: { top: '#B3202A', side: '#7C131B', ring: '#FFF1C4', crown: '#FFD25E' }, '-1': { top: '#FFF1C4', side: '#D9B864', ring: '#17405A', crown: '#17405A' } };
// The crimped edge: in and out 21 times, like a real cap.
const edge = (() => {
  let d = '';
  for (let i = 0; i < TEETH * 2; i++) {
    const at = (k, r) => { const a = (k / (TEETH * 2)) * 2 * Math.PI; return (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); };
    if (!i) d = 'M' + at(0, 43.5);
    d += 'Q' + at(i + 0.5, i % 2 ? 39.5 : 45.5) + ' ' + at(i + 1, 42.5);
  }
  return d + 'Z';
})();
const crown = 'M29 65L25 38L38 50L50 31L62 50L75 38L71 65Z';
function cap(c, y, king) {
  return `<g transform="translate(0 ${y})"><path d="${edge}" transform="translate(0 6)" fill="${c.side}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="${edge}" fill="${c.top}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    + `<circle cx="50" cy="50" r="32" fill="none" stroke="${c.ring}" stroke-width="${king ? 3 : 4}"/>`
    + (king ? `<path d="${crown}" fill="${c.crown}" stroke="${c.crown === INK ? c.top : INK}" stroke-width="3" stroke-linejoin="round"/>` : `<circle cx="50" cy="50" r="17" fill="${c.ring}"/>`) + '</g>';
}
// p is a piece as in rules.js: 1 red, 2 red king, -1 cream, -2 cream king
const inside = (p) => {
  const c = LOOK[Math.sign(p)], king = Math.abs(p) === 2;
  return `<ellipse cx="50" cy="${king ? 62 : 58}" rx="45" ry="40" fill="#061621" fill-opacity=".28"/>` + (king ? cap(c, 5, true).replace(/<circle.*<\/g>$/, '</g>') + cap(c, -9, true) : cap(c, -2, false));
};
const svg = (p) => `<svg viewBox="0 0 100 100" aria-hidden="true">${inside(p)}</svg>`;
return { inside, svg };
})();
if (typeof module !== 'undefined') module.exports = Caps;
