# Cake Stand Mahjong

Free mahjong solitaire, the tile matching kind: take the tiles away two at a time until the table is clear. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/mahjong/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/faces.js`: the pictures on the tiles, 36 in each of two sets
- `app/rules.js`: the shapes, which tiles can move, dealing, shuffling and looking for a way to win, with nothing about the page in it
- `app/game.js`: drawing, taps, keys and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

Tiles are dealt by clearing the table backwards, so every deal and every shuffle can be won.
The pictures were drawn for this game. The Chinese characters on the classic tiles are outlines from Noto Serif TC, which is under the SIL Open Font License.
The games share one web address, so saved games and offline copies here all start with `tablecloth-mahjong`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/mahjong/`. If the folder moves, change it there.
