# Dishpan Hands

Spite and Malice, the old two-deck card game, against the computer: kings are wild, and the first to use up their pile wins. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/spite-and-malice/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules and the computer player, with nothing about the page in it
- `app/game.js`: drawing, taps, dragging, the computer's turn and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The cards are shuffled with the browser's own random source. The computer and the hints choose from `Rules.seen()`, which holds only what a player at the table could see.
The games share one web address, so saved games and offline copies here all start with `tablecloth-spite`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/spite-and-malice/`. If the folder moves, change it there.
