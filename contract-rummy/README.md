# Patty Meld

A free contract rummy game: each round asks for its own sets and runs, and the lowest score wins. Play the computer in seven rounds or a short game of four. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/contract-rummy/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules, the scoring and the computer player, with nothing about the page in it
- `app/game.js`: drawing, taps, drags, the computer's turn and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The rules follow contract rummy, a public card game from the 1940s, with our own list of rounds. The cards are shuffled with the browser's own random source. The computer is only given what a player across the table could see.
The games share one web address, so saved games and offline copies here all start with `tablecloth-contract-rummy`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/contract-rummy/`. If the folder moves, change it there.
