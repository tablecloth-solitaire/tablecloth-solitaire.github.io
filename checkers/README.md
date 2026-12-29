# Picnic Checkers

Free American checkers, against the computer or with two players on one screen. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/checkers/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/caps.js`: the pieces, drawn as bottle caps
- `app/rules.js`: the rules and the computer player, with nothing about the page in it
- `app/game.js`: drawing, taps, drags, keys and saving
- `app/board.css`: the board, shared with the chess game. Its rules are copied into `app/style.css`, which is what the pages load
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The rules are the usual American ones: jumps must be taken, any jump will do, kings move one square both ways, and a piece crowned by a jump stops there.
A game is a draw when the same position comes up three times, or after 40 turns each with no jump and only kings moving.
The games share one web address, so saved games and offline copies here all start with `tablecloth-checkers`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/checkers/`. If the folder moves, change it there.
