# Incursion Helper for Scalpel

A [Scalpel](https://github.com/scalpelpoe/scalpel) plugin for Path of Exile 1 that tells you, on Alva's **Temple of Atzoatl** screen, which architect to kill and which door to open from the current room.

Press the hotkey while the temple screen is open. A small box appears at the right edge of the game:

![Badges](docs/overlay-badges-door.png)

- **Top line:** the architect to kill. **LEFT** (red) / **RIGHT** (blue) is the architect's side in the incursion panel; **CHANGE** (green) / **UPGRADE** (yellow) is what killing them does to the room.
- **DOOR (below the divider):** the direction of the door to open from this room (UP, DOWN, LEFT, RIGHT or a diagonal such as UP RIGHT). **BACKUP** marks a backup door: the room's shortest link to the Entrance needs no door here, so it opens a second route instead.

Nothing else is drawn. Press the hotkey again (or Esc) to hide it.

![Example](docs/overlay-example-door.webp)

## Strategy

- Only S tier families matter: **Atziri** (Cradle of Creation), **Gems** (Doryani's Institute), **Corrupting** (Locus of Corruption), **Sacrificing** (Apex of Ascension) and **Currency** (Wealth of the Vaal). Room names follow the [wiki](https://www.poewiki.net/wiki/Incursion_room).
- Each result is valued as **tier 3 price × chance to reach tier 3** with the incursions left (read from "N Incursions Remaining"). Prices are editable in the plugin's tab (defaults: 500c / 200c / 200c / 50c / 0c).
- Ties go to a family the temple does not have yet, then Cradle > Gems > Corrupting > Sacrificing > Currency.
- If no result is S tier and one architect would only upgrade a non S room, it kills the **CHANGE** architect, so the room offers two fresh results next time.
- Every S tier room, the Apex and the current room must connect to the Entrance. It plans the fewest doors and shows only the ones you can open now.

## Install

Until it is listed in Scalpel's registry, sideload it:

1. Download `plugin.js` and `manifest.json` from [Releases](https://github.com/portlek/scalpel-incursion/releases).
2. In Scalpel: Settings → Developer → Developer mode → **Load unpacked plugin...**, and pick the folder with both files.
3. Bind **Toggle Incursion Helper** in Settings → Macros.

Needs Scalpel 1.0.7 or newer on Windows. The game must run windowed or windowed fullscreen.

## How it works

`captureGameWindow` grabs the game window. [tesseract.js](https://github.com/naptha/tesseract.js) reads the room names, the incursion panel and the two layout anchors (the "Temple of Atzoatl" title and "N Incursions Remaining"). Door connections and the selected room's gold frame are read from pixel colours. The result is drawn on Scalpel's click-through annotation overlay.

The first run downloads the OCR engine and English data (a few MB) from jsDelivr; they are cached after that. Screenshots never leave your machine.

## Development

```bash
npm install
npm test                 # logic tests + end-to-end OCR on testdata/ screenshots
npm run install:scalpel  # build and copy into %APPDATA%\Scalpel\plugins, then restart Scalpel
```

`npm test` writes annotated screenshots and per-image logs to `test-output/`.

## License

MIT
