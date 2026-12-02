# Incursion Helper for Scalpel

A [Scalpel](https://github.com/scalpelpoe/scalpel) plugin for Path of Exile 1 that tells you, on Alva's **Temple of Atzoatl** screen, which architect to kill and which door to open from the current room.

Press the hotkey while the temple screen is open. A small box appears at the right edge of the game:

![Badges](docs/badges.v7.png)

<sub>Three of these are real results from test screenshots; the RIGHT UPGRADE one is drawn by the same code on a clean screenshot, since none of the test screenshots ends in an upgrade.</sub>

- **SELECTION:** the architect to kill. **LEFT** (red) / **RIGHT** (blue) is the architect's side in the incursion panel; **CHANGE** (green) / **UPGRADE** (yellow) is what killing them does to the room.
- **DOOR:** the direction of the door to open from this room (UP, DOWN, LEFT, RIGHT or a diagonal such as UP RIGHT). **BACKUP** marks a backup door: the room's shortest link to the Entrance needs no door here, so it opens a second route instead.

Nothing else is drawn. Press the hotkey again (or Esc) to hide it.

![Example](docs/example.v7.webp)

## Strategy

- By default only the S tier families are **wanted**: **Atziri** (Cradle of Creation), **Gems** (Doryani's Institute), **Corrupting** (Locus of Corruption), **Sacrificing** (Apex of Ascension) and **Currency** (Wealth of the Vaal). Room names follow the [wiki](https://www.poewiki.net/wiki/Incursion_room).
- It kills the architect whose result is **highest in your room priority** (default Cradle > Gems > Corrupting > Sacrificing > Currency). Within the same family, the higher tier wins, so an upgrade beats a fresh tier 1 room.
- A result that can still reach tier 3 with the incursions left (read from "N Incursions Remaining") beats one that cannot. When tier 3 is out of reach the room keeps the tier it ends with, so there the **higher tier wins** and your priority only breaks ties: on the last incursion, upgrading Sacrificial Chamber to Hall of Offerings beats a fresh Gemcutter's Workshop.
- It never replaces the current room with something it ranks lower.
- With the atlas passive that upgrades a room one extra tier (on by default), an upgrade goes two tiers at once: the panel says "upgrade to Hall of Offerings", but the room becomes Apex of Ascension. Tier 3 chances count with it too.
- If no result is wanted and one architect would only upgrade a room that is not wanted, it kills the **CHANGE** architect, so the room offers two fresh results next time.
- Every wanted room, the Apex and the current room must connect to the Entrance. It plans the fewest doors and shows only the ones you can open now.
- It also opens a door from the current room to every neighbour that is still cut off from the Entrance: doors from this room can only be opened during this incursion, and an unlinked room cannot be visited in the temple.

## Settings

Everything is in the plugin's **Incursion** tab in Scalpel:

- **Hotkey:** click the field and press a key to bind the overlay (the same binding as **Toggle Incursion Helper** in Settings → Macros).
- **Upgrades skip a tier:** turn off if you do not have the extra-tier atlas passive.
- **Room priority:** all 25 room families, most wanted first. Drag them (or use the arrows) into your order. The **WANTED / IGNORED** line splits them: rooms above it are wanted, rooms below it do not matter. Drag the line too. Hover a room to see its tiers and what it does. **Reset to defaults** restores the default order.
- **Last reading** (developer mode only): what the last overlay run saw, for troubleshooting.

Changes apply the next time you open the overlay.

## Install

Until it is listed in Scalpel's registry, sideload it:

1. Download `plugin.js` and `manifest.json` from [Releases](https://github.com/portlek/scalpel-incursion/releases).
2. In Scalpel: Settings → Developer → Developer mode → **Load unpacked plugin...**, and pick the folder with both files.
3. Open the **Incursion** tab and set a hotkey.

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

`npm test` writes annotated screenshots and per-image logs to `test-output/`. `README=1 npm test` also regenerates the images in `docs/`.

## License

MIT
