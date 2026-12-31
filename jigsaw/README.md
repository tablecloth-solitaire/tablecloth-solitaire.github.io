# Cobbler Jigsaw

Free jigsaw puzzles, from nine old photos or the player's own. No ads, no accounts, no clock, no libraries and no build step. A companion to Tablecloth Solitaire.

Its folder on the shared address is `/jigsaw/`.

- `index.html`: the start page, with the steps for installing
- `play.html`: the game
- `app/pieces.js`: cutting a picture into pieces, and what joins to what, with nothing about the page in it
- `app/photos.js`: keeps the player's own photos in the browser's storage on their device
- `app/pictures.js`: the list of pictures that come with the game
- `app/game.js`: drawing, fingers, keys, the buttons and saving
- `app/style.css`: the look, shared with the other games
- `app/install.js`: the Install button, where the browser supports it
- `icons/preview.png`: the picture that shows when someone shares the link
- `sw.js`: offline play. **Change `VERSION` whenever any file changes.**

## The player's photos

A photo is opened in the browser, cut to the frame, made smaller and stored on the device (IndexedDB). It is never sent anywhere. The Content-Security-Policy in `play.html` backs that up: `connect-src 'none'` and `form-action 'none'` leave the game page no way to send anything. Keep both. The stored copy is redrawn, so the place and time a phone writes into a photo are not in it.

## Where the pictures came from

All nine are photographs in the public domain, from The Metropolitan Museum of Art. Its page for each one marks it "Public Domain" (read December 31, 2026), and the museum gives such pictures away for any use under [Creative Commons Zero](https://www.metmuseum.org/en/policies/image-resources). They were cut to fit, and three were made a little brighter. The museum has nothing to do with this game.

| File | Photograph | Museum page |
| --- | --- | --- |
| train | Locomotive #133, U.S.M.R.R., Andrew Joseph Russell, 1861–65 | https://www.metmuseum.org/art/collection/search/268079 |
| cat | Cat and Sweetpeas, Moss, about 1907 (autochrome) | https://www.metmuseum.org/art/collection/search/265725 |
| dog | Dog Posing for Portrait in Photographer's Studio Chair, Rufus Anson, about 1855 | https://www.metmuseum.org/art/collection/search/285425 |
| hippo | The Hippopotamus at the Zoological Gardens, Regent's Park, Juan de Borbón, 1852 | https://www.metmuseum.org/art/collection/search/283086 |
| mountain | Mirror View of Cathedral Rocks, Yosemite, attributed to Carleton E. Watkins, about 1872 | https://www.metmuseum.org/art/collection/search/264930 |
| ship | La Reine Hortense, Yacht de l'empereur, Havre, Gustave Le Gray, 1856 | https://www.metmuseum.org/art/collection/search/285467 |
| fruit | Still Life with Fruit, Roger Fenton, 1860 | https://www.metmuseum.org/art/collection/search/283087 |
| beach | Pensarn Beach, Francis Bedford, 1860s | https://www.metmuseum.org/art/collection/search/285960 |
| city | Boston, as the Eagle and the Wild Goose See It, James Wallace Black, 1860 | https://www.metmuseum.org/art/collection/search/283189 |

The icons are our own drawing.

The games share one web address, so saved puzzles, photos and offline copies here all start with `tablecloth-jigsaw`. The pages and the manifest hold the full address `tablecloth-solitaire.github.io/jigsaw/`. If the folder moves, change it there.
