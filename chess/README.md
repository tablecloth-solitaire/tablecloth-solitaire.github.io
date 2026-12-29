# Chess Pie

Free chess, against the computer or with two players on one screen. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/chess/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/pieces.js`: the pieces, drawn for this game
- `app/rules.js`: the rules and the computer player, with nothing about the page in it
- `app/game.js`: drawing, taps, drags, keys and saving
- `app/board.css`: the board, shared with the checkers game. Its rules are copied into `app/style.css`, which is what the pages load
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The usual rules of chess, with castling, taking in passing and promotion. A draw is called by itself on stalemate, too few pieces, the same position three times, or 50 moves each with no pawn moved and nothing taken.
The easier levels overlook things on purpose. Nothing is looked up in a table of openings.
The games share one web address, so saved games and offline copies here all start with `tablecloth-chess`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/chess/`. If the folder moves, change it there.
