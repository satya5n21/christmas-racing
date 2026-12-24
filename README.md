# Last Sleigh Standing

A 3D Christmas driving game. Deliver every present before sunrise, then outrun the avalanche home.

- **Play:** open `dist/index.html` in a browser. It is one self-contained file, no internet needed.
- **Develop:** `npm install`, then `npm run dev`. `npm run build` recreates `dist/index.html`.

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive |
| Space | Drift (fills boost); let go for a turbo. In the air: flip, or roll while steering |
| Shift | Rocket boost |
| E or left click | Throw a gift |
| Q | Use pickup |
| H | Horn, scares elves |
| M / Esc | Mute / pause |

**Graphics** can be set to Auto, High, Medium or Low from the title and pause screens. Auto lowers detail when frames run slow.

Difficulty lives in `src/main.js` (`maxTime`, `quota`, and `add` in `deliver`) and `advance` in `src/mountain.js`.
`src/dev-bot.js` is an autopilot for testing balance. It is left out of the build.

Planned next: multiplayer, see [plans/three-santas.md](plans/three-santas.md).
