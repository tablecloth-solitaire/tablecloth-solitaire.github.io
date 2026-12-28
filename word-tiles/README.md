# Tea Tray Words

A free word tile game with big letters, for one person against the computer or two people passing a phone. No ads, no accounts, no libraries and no build step.

Play it at https://tablecloth-solitaire.github.io/word-tiles/

## Changing it
**Change `VERSION` in `sw.js` whenever you change any file**, or people keep the old copy.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000

## What's here
- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/words.js`: the words that count, squeezed small
- `app/words-long.js`: words of 12 letters or more, which only fit the full tray. The page asks for it when someone plays on that tray
- `app/rules.js`: letters, squares, scoring, and the three computer players, with nothing about the page in it
- `app/meanings.js`: finds what a word means, or the word it comes from
- `app/meanings-text.js`: the meanings, about 1.4 MB to download. It's fetched after the game is up and kept in its own offline copy. When it changes, raise the number in `tablecloth-word-tiles-meanings-2`, in both `app/meanings.js` and `sw.js`.
- `app/game.js`: drawing, taps, drags, turns and saving
- `sw.js`: offline play
- `fonts/`: Atkinson Hyperlegible, made by the Braille Institute for people with low vision (license included)

## The words
- Most come from ENABLE, a word list that Alan Beale and M. Cooper put in the public domain. Thank you.
- More, British ones above all, come from YAWL by Mendel Leo Cooper (public domain) and the [Letterpress word list](https://github.com/lorenbrichter/Words) by Loren Brichter (CC0). Thank you both.
- The two and three letter words were checked against what British and American word games accept.
- The Q tile is always QU, so words like "qi" can't be spelled.
- Other newer words, British spellings and how well known each word is come from [SCOWL](http://wordlist.aspell.net/), Copyright 2000-2018 by Kevin Atkinson. Its notice is at the top of `app/words.js` and has to stay there.
- Rude words and slurs are left out. The computer also skips words that most people wouldn't know.

## What the words mean
- Tap a word on the tray, or slide a finger across it.
- Meanings come from [WordNet 3.1](https://wordnet.princeton.edu/), Copyright 2011 by Princeton University, then Chambers's Twentieth Century Dictionary (1908) and Webster's Unabridged (1913), both in the public domain. The short, odd, newest and most everyday words were written for this game. WordNet's notice is at the top of `app/meanings-text.js` and has to stay there.
- Some rare words count but have no meaning. The game says so.

## The three trays
- Regular: 9 squares across, 51 letters, and what a new player gets. Big: 11 across, 80 letters. Full: 15 across, 100 letters. All three are at the top of `app/rules.js`. The last one picked stays picked.
- On a phone the full tray zooms in where a word is being put, because its squares are only about 24 pixels wide there.
- A saved game from before there were three carries on.

## Good to know
- The game in progress is saved in that browser only. Nothing is sent anywhere.
- It is made to live at `/word-tiles/` beside Tablecloth Solitaire. The games share one web address, so keep the names here starting with `tablecloth-word-tiles`, and keep the full path in the manifest's `id`, or phones will think two games are one app.
