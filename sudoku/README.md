# Trivet Sudoku

Free sudoku with big numbers. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/sudoku/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: making puzzles, checking them and working out hints, with nothing about the page in it
- `app/game.js`: drawing, taps, keys and saving
- `app/style.css`: the look, taken from Tablecloth Solitaire
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

Every puzzle has exactly one answer and can be finished without guessing. The app checks both before showing it.
The games share one web address, so saved games and offline copies here all start with `tablecloth-sudoku`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/sudoku/`. If the folder moves, change it there.
