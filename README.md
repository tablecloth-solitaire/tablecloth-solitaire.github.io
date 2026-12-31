# Tablecloth Solitaire

Free Klondike solitaire with big cards. No ads, no accounts, no libraries and no build step.

Play it at https://tablecloth-solitaire.github.io/

## Changing it
GitHub Pages serves these files as they are, so a push to `main` updates the site.

**Change `VERSION` in `sw.js` whenever you change any file**, or people keep the old copy.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000

## What's here
- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/rules.js`: the rules, with nothing about the page in it
- `app/game.js`: drawing, taps, drags and saving
- `app/install.js`: the Install button, where the browser supports it
- `sw.js`: offline play
- `icons/preview.png`: the picture that shows when someone shares the link
- `fonts/`: Atkinson Hyperlegible, made by the Braille Institute for people with low vision (license included)

## Good to know
- Every deal can be won, unless the player unchecks "Only deal games that can be won" under How to play. While it's checked, the app plays each shuffle through to the end before dealing it, and skips the ones it can't win. Unchecked, it deals whatever the shuffle gives.
- The game in progress is saved in that browser only. Nothing is sent anywhere.
- Each page tells the browser to refuse files from any other site, so an ad or tracker can't load.
- To move or rename it, search for `tablecloth-solitaire.github.io` and `Tablecloth Solitaire`. They're in the two pages, `sitemap.xml`, `manifest.webmanifest` and this file.
