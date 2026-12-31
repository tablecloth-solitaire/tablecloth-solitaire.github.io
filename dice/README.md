# Dinner Rolls

A free dice game: five dice, three rolls and a 13-box score card. Play alone, against the computer, or two players on one screen. No ads, no accounts, no timer, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/dice/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules, the scoring and the computer player, with nothing about the page in it
- `app/game.js`: drawing, taps, the computer's turn and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

The dice come from the browser's own random source, and every face has the same chance. The computer rolls the same dice you do. On each roll it works out the odds for every set of dice it could keep; the easier levels misjudge them on purpose.
The games share one web address, so saved games and offline copies here all start with `tablecloth-dice`.

The pages and the manifest hold the full address `tablecloth-solitaire.github.io/dice/`. If the folder moves, change it there.
