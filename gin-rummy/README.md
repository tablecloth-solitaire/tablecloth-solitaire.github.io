# Gingham Rummy

Free gin rummy against the computer, with big cards. No ads, no coins, no accounts, no libraries and no build step.

Play it at https://tablecloth-solitaire.github.io/gin-rummy/

## Changing it
**Change `VERSION` in `sw.js` whenever you change any file**, or people keep the old copy.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000

## What's here
- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules, the scoring and the three computer players, with nothing about the page in it
- `app/game.js`: drawing, taps, drags, turns and saving
- `sw.js`: offline play
- `fonts/`: Atkinson Hyperlegible, made by the Braille Institute for people with low vision (license included)

## The rules it uses
- Ten cards each. The first face-up card can be taken or passed by each player in turn.
- Knock with 10 points or less left over. The other player adds cards to the knocker's sets and runs where they fit, except after gin.
- Gin and undercut are worth 25 extra. A tie counts as an undercut. The first to 100 wins.
- With two cards left in the deck nobody scores, and the same dealer deals again. Otherwise the deal takes turns.
- There's no big gin, and no bonus points at the end of a game.

## Good to know
- The computer never sees your cards. It only gets what `seen()` in `app/rules.js` gives it: its own hand, the cards thrown away, and what you took or left.
- The game in progress is saved in that browser only. Nothing is sent anywhere.
- It is made to live at `/gin-rummy/` beside Tablecloth Solitaire. The games share one web address, so keep the names here starting with `tablecloth-gin-rummy`, and keep the full path in the manifest's `id`, or phones will think two games are one app.
