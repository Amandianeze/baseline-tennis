# Baseline

A pocket tennis game for the browser: a retro handheld you can actually play, with a four-event tour, eight opponents who each play differently, three court surfaces and a stamina system.

## Run it

```sh
npm install
npm run dev        # play at the address it prints
npm test           # rules, physics, tour and save tests
npm run build      # type-check and build to dist/
npm run balance    # print how a steady bot fares against each opponent
```

The controls are listed under the console on the page itself.

## How the code is laid out

| Folder | What it holds |
| --- | --- |
| `src/sim` | The match itself: ball physics, shots, scoring, surfaces, opponents and their AI. No drawing, sound, clock or `Math.random`. |
| `src/career` | The tour (events, draws, simulated results) and the save file. |
| `src/render` | Draws one frame of a match onto the 160 × 208 canvas. |
| `src/audio` | Generated sound effects and tunes. |
| `src/input` | Keyboard and on-screen buttons, read once per frame. |
| `src/ui` | Menus, scoreboard, and the glue between the controls and the simulation. |
| `tests` | Vitest suites, plus a headless bot that plays whole matches. |

The simulation is deterministic: `new Match({ seed, ... })` stepped with the same inputs always produces the same match. That is what makes it testable, and it is the groundwork for replays and online play.

## Tuning

- **Shots and serves** are rows of numbers in `src/sim/shots.ts`.
- **Opponents** are rows of numbers in `src/sim/opponents.ts`. `tune()` makes any of them sharper or duller without changing their style; the tour uses it to make later events harder.
- **Surfaces** are in `src/sim/surfaces.ts`: how much pace and height the ball keeps at the bounce, and the four-tone palette.
- **Events** are in `src/career/tour.ts`.

Progress is saved in the browser's local storage under `baseline-save-v1`.
