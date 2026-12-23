# Studio

What draws the moving parts of the profile. Plain Node, no dependencies.

| File | What it does |
|---|---|
| `level.mjs` | Turns the public contribution calendar into `assets/level-*.svg`: the whole year, and the last 17 weeks for phones. Runs every night (`.github/workflows/level.yml`). |
| `create.mjs` | Places a visitor's cubes when they open a "CTRL + CREATE" issue, draws `assets/create.png`, thanks them and closes the issue (`.github/workflows/create.yml`). |
| `create.json` | How far the current sculpture is, and who built it. `builders` holds GitHub account ids. |
| `cubes/` | The sculptures, in the order they get built. Each cube is five bytes: x, y, z, colour, and how open its place is. |
| `letters.json` | The outlines of the letters in the level, from [Host Grotesk](https://github.com/Element-Type/HostGrotesk) (SIL Open Font License, see `host-grotesk-OFL.txt`). |

The figure in the header and the turning sculptures were filmed from the 3D engine of [zendysantos.vercel.app](https://zendysantos.vercel.app).

To take a username off the profile, add it to `hidden` in `create.json`, then run "CTRL + CREATE" by hand from the Actions tab.

To stop the building game, delete `create.yml` and the "Your turn" part of the README.
