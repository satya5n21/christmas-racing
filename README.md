# Last Sleigh Standing

A 3D Christmas driving game. Deliver every present before sunrise, then outrun the avalanche home.

- **Play online:** https://satya5n21.github.io/christmas-racing/ (phones go to the touch version). Every push to `main` republishes it.
- **Play offline:** open `dist/index.html` in a browser. It is one self-contained file, no internet needed.
- **Play on a phone:** `dist/mobile.html` is a separate touch version. Run `npm run phone`, then open the Network address it prints, plus `/mobile.html`, on a phone on the same Wi-Fi.
- **Develop:** `npm install`, then `npm run dev`. `npm run build` recreates both files in `dist`.

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive |
| Space | Drift (fills boost); let go for a turbo. In the air: flip, or roll while steering |
| Shift | Rocket boost |
| E or left click | Throw a gift |
| Q | Use pickup |
| H | Horn, scares elves |
| M / Esc | Mute / pause |

The mobile page is `mobile.html`, `src/mobile.css` and `src/touch.js`. Everything else is shared with the desktop game.

**Graphics** can be set to Auto, High, Medium or Low from the title and pause screens. Auto lowers detail when frames run slow.

Difficulty lives in `src/main.js` (`maxTime`, `quota`, and `add` in `deliver`) and `advance` in `src/mountain.js`.
`src/dev-bot.js` is an autopilot for testing balance. It is left out of the build.

Planned next: multiplayer, see [plans/three-santas.md](plans/three-santas.md).
