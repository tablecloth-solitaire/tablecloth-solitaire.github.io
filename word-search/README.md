# Placemat Word Search

Free word search puzzles with big letters. No ads, no accounts, no libraries and no build step.

Play it at https://tablecloth-solitaire.github.io/word-search/

## Changing it
**Change `VERSION` in `sw.js` whenever you change any file**, or people keep the old copy.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000

## What's here
- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/words.js`: the topics and their words. This is the file to edit for new ones.
- `app/rules.js`: making puzzles and checking answers, with nothing about the page in it
- `app/game.js`: drawing, drags, taps and saving
- `sw.js`: offline play
- `fonts/`: Atkinson Hyperlegible, made by the Braille Institute for people with low vision (license included)

## Good to know
- Every listed word is in the puzzle exactly once, and random letters are never allowed to spell a rude word.
- The puzzle in progress is saved in that browser only. Nothing is sent anywhere.
- It is made to live at `/word-search/` beside Tablecloth Solitaire. The two share one web address, so keep the names here starting with `tablecloth-word-search`, and keep the full path in the manifest's `id`, or phones will think the two games are one app.
