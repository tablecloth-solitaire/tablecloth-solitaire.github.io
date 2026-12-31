# Lazy Susan’s Crazy Eights

Classic Crazy Eights with a regular deck, against one to three computer players: match the suit or the number, eights are wild, and the first to run out of cards scores what the others still hold. Twos, queens and aces can be turned on as special cards. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/crazy-eights/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules and the computer players, with nothing about the page in it
- `app/game.js`: drawing, taps, dragging, the others' turns and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The cards are shuffled with the browser's own random source. The computer players and the hints choose from `Rules.seen()`, which holds only what a player at the table could see.
The games share one web address, so saved games and offline copies here all start with `tablecloth-eights`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/crazy-eights/`. If the folder moves, change it there.
