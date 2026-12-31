# Puchre

Euchre, the old trick-taking card game, with a computer partner against two computer opponents. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/euchre/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules and the computer players, with nothing about the page in it
- `app/game.js`: drawing, taps, dragging, the other players' turns and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The cards are shuffled with the browser's own random source. The computer players and the hints choose from `Rules.seen()`, which holds only what that player at the table could see.
The games share one web address, so saved games and offline copies here all start with `tablecloth-euchre`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/euchre/`. If the folder moves, change it there.
