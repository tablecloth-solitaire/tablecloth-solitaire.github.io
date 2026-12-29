// The chess pieces, drawn for this game: custard and chocolate, with a crimped edge like a pie crust. Each one fills a square of 100 by 100.
const Pieces = (() => {
const foot = '<path d="M21 92Q19 83 27 80Q31 76 37 78Q43 74 50 77Q57 74 63 78Q69 76 73 80Q81 83 79 92Z"/><path class="line" d="M33 86v6M42 84v8M50 83v9M58 84v8M67 86v6"/>';
const shapes = {
  P: '<path d="M43 45H57C57 58 62 68 67 78H33C38 68 43 58 43 45Z"/>' + foot + '<path d="M35 43Q35 39 39 39H61Q65 39 65 43Q65 48 61 48H39Q35 48 35 43Z"/><circle cx="50" cy="27" r="14"/>',
  R: '<path d="M36 40H64L68 78H32Z"/>' + foot + '<path d="M26 14H38V22H44V14H56V22H62V14H74V34L66 42H34L26 34Z"/><path class="line" d="M35 33H65M37 66H63"/>',
  N: '<path d="M32 78C32 64 50 60 49 46C43 53 36 51 32 56C28 62 17 60 16 51C15 44 24 37 26 29C28 21 34 16 41 14L42 5L52 13C71 15 80 36 74 78Z"/>' + foot + '<path class="line" d="M57 21C68 32 68 52 64 70M24 50L29 47"/><circle class="dot" cx="39" cy="29" r="3.600"/>',
  B: '<path d="M42 56H58L66 78H34Z"/>' + foot + '<path d="M50 14C67 25 72 41 62 54H38C28 41 33 25 50 14Z"/><path d="M34 57Q34 52 39 52H61Q66 52 66 57Q66 62 61 62H39Q34 62 34 57Z"/><circle cx="50" cy="11" r="6"/><path class="line" d="M50 26V44M42 35H58"/>',
  Q: '<path d="M35 58H65L69 78H31Z"/>' + foot + '<path d="M15 27L31 43L33 17L44 40L50 13L56 40L67 17L69 43L85 27L73 61H27Z"/><circle cx="15" cy="25" r="5.500"/><circle cx="33" cy="15" r="5.500"/><circle cx="50" cy="11" r="5.500"/><circle cx="67" cy="15" r="5.500"/><circle cx="85" cy="25" r="5.500"/><path class="line" d="M30 53H70M35 68H65"/>',
  K: '<path d="M34 60H66L70 78H30Z"/>' + foot + '<path d="M45 3H55V11H63V20H55V32H45V20H37V11H45Z"/><path d="M50 36C55 26 82 24 82 41C82 51 73 55 71 63H29C27 55 18 51 18 41C18 24 45 26 50 36Z"/><path class="line" d="M50 38V54M31 55H69M35 69H65"/>',
};
const names = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
const svg = (letter, dark) => `<svg viewBox="0 0 100 100" class="man ${dark ? 'choc' : 'cream'}" aria-hidden="true">${shapes[letter]}</svg>`;
return { shapes, names, svg };
})();
if (typeof module !== 'undefined') module.exports = Pieces;
