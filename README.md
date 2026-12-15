# baseline-tennis

Single-file canvas tennis game. No build step.

## How to run

Open `index.html` in a browser, or serve this folder with any static server.
# Baseline

A pocket tennis game for the browser: a retro handheld you can actually play, with a four-event tour, eight opponents who each play differently, three court surfaces and a stamina system.

## Run it

```sh
npm install
npm run dev        # play at the address it prints
npm test           # rules, physics, pressure, tour and save tests, and the balance gate
npm run build      # type-check and build to dist/
npm run balance    # the balance gate on its own, with its tables printed
```

The controls are listed under the console on the page itself.

Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/deploy.yml`. Pages must have GitHub Actions as its source: the game is TypeScript and cannot be served straight from the repository.

## How the code is laid out

| Folder | What it holds |
| --- | --- |
| `src/sim` | The match itself: ball physics, shots, scoring, surfaces, opponents and their AI. No drawing, sound, clock or `Math.random`. |
| `src/career` | The tour (events, draws, simulated results) and the save file. |
| `src/render` | Draws one frame of a match onto the 160 × 208 canvas. |
| `src/audio` | Generated sound effects and tunes. |
| `src/input` | Keyboard and on-screen buttons, read once per frame. |
| `src/ui` | Menus, scoreboard, and the glue between the controls and the simulation. |
| `tests` | Vitest suites, plus headless bots of different skill that play whole matches. |

The simulation is deterministic: `new Match({ seed, ... })` stepped with the same inputs always produces the same match. That is what makes it testable, and it is the groundwork for replays and online play.

## Tuning

- **Shots and serves** are rows of numbers in `src/sim/shots.ts`. `risk` is how much of the pressure on the hitter a shot feels: a slice shrugs it off, a flat drive does not.
- **Pressure** is `Match.pressure()` in `src/sim/match.ts`: reach, running and the pace of the incoming ball, for both players. `forced()` turns it into a chance of an error.
- **Opponents** are rows of numbers in `src/sim/opponents.ts`. `err` is how often they miss a ball they are set for, and `poise` scales the pressure they feel. `tune()` makes any of them sharper or duller without changing their style; the tour uses it to make later events harder.
- **Surfaces** are in `src/sim/surfaces.ts`: how much pace and height the ball keeps at the bounce, and the four-tone palette.
- **Events** are in `src/career/tour.ts`.
- **Court size** is `RUN` in `src/sim/constants.ts`, which scales how fast everyone runs.

## Balance

`tests/balance.test.ts` plays a ladder of bots (a novice, a club player and a pro, plus one player limited to a single shot) against all eight opponents on every surface, and fails if the game drifts out of shape:

- a player with one shot wins fewer than half their sets against the top half of the tour, and the same player using every shot wins more than half;
- better timing and reactions win more, against everyone;
- a club player wins about half the time against the middle of the tour;
- a set lasts four to six minutes on average, and no pairing runs past twelve.

The bots are in `tests/bot.ts`. They stand in for people and are not a substitute for playing the game: after changing a number, run `npm run balance`, then play a set.

Progress is saved in the browser's local storage under `baseline-save-v1`.
