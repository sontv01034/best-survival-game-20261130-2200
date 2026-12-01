# Emberfall Hollow

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A lantern-keeper. A hollow that hungers. One night at a time.

**Emberfall Hollow** is an original top-down survival game that runs entirely
from static files in a desktop browser — no network, no build step. You are
Wren, a lantern-keeper stranded in a misty forest hollow. Gather wood, stone,
fiber and berries while the sun is up, build a campfire and a lean-to before
dark, eat when hunger gnaws, and keep the grey wolves at bay through the
night — by firelight, by torch, or by axe.

## How to play

Serve `game/` with any static server and open `index.html`:

```sh
python3 -m http.server --directory game 8080
```

or, from this repository, `node serve.ts` if present.

- **WASD / arrows** — move
- **Click** — swing the axe (chop, mine, pick, or fight)
- **E** — gather the nearest resource
- **Q** — eat berries · **F** — feed the campfire wood · **T** — raise/lower torch
- **C** — crafting panel · **1–5** — craft · **M** — mute · **R** — try again

## The loop

- **Day** (dawn → day → dusk): gather wood from oaks and pines, stone from
  rocks, berries from bushes, fiber from grass tufts. Bushes regrow.
- **Craft**: campfire (wolves fear its light — keep it fed), lean-to shelter
  (mend wounds, stay dry), torch (carry light), berry stew and roast wolf
  meat (cooked over a campfire).
- **Night**: grey wolves come out of the treeline. They circle firelight and
  charge when they smell hunger. Rain makes hunger drain faster.
- **Survive**: hunger drains day and night; starving hurts. Firelight and
  shelter slowly mend you. How many nights can you last?

## Layout

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` — the page; `game/src/` holds the game's own source,
  one file per job: `main.js` (loop), `world.js` (generation), `player.js`
  (movement, gathering, crafting actions), `wolves.js` (the pack),
  `crafting.js` (inventory and recipes), `daynight.js` (clock and rain),
  `render.js` (world, light and HUD), `input.js`, `audio.js` (synthesized
  sounds, no audio files), `shots.js` (deterministic screenshot scenes).
- `screenshots/` — four real renders of the game in a browser.

Built for the [best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200) on make.fun. All art, names and sounds are original.
