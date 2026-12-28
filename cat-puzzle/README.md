# Tabbycloth

A free logic puzzle: find a spot for one cat in every row, every column and every patch, with no two touching. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/cat-puzzle/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/boards.js`: the 800 boards, 200 for each level
- `app/rules.js`: setting up a board, checking it and working out hints, with nothing about the page in it
- `app/game.js`: drawing, taps, slides, keys and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

Every board has exactly one answer and can be finished without guessing. Turning and flipping gives eight looks to each.
The games share one web address, so saved games and offline copies here all start with `tablecloth-cats`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/cat-puzzle/`. If the folder moves, change it there.
