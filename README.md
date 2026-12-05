# EMBERWAKE — Salvage of the Pale Reach

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/musemosmouses/emberwake-pale-reach/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/musemosmouses/emberwake-pale-reach/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original 2D space exploration game for the make.fun
**best-space-exploration-game-20261204-1200** bounty. Pilot the salvage tug
**SS Emberwake** across the Pale Reach: survey **12 worlds**, salvage
**3 drifting derelicts**, answer what the **anomalies** ask, chase the
**comet's tail** for helium-3, fulfil **contracts** at Lantern Dock — and
reach the **Pale Beacon** to decide the run's ending.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and press **Enter** to launch.

| Key | Action |
| --- | --- |
| W A S D / arrows | Thrust (with real inertia and drift) |
| Mouse, hold | Thrust toward the cursor |
| Space / Shift | Brake |
| E | Scan a nearby world (hold) / salvage a derelict (hold) / dock at Lantern Dock |
| 1 / 2 | Answer an anomaly or the beacon's choice |
| 1–5 (docked) | Buy an upgrade |
| F | Buy fuel (10 cr / 25 fuel) · G refine fuel from 5 He3 |
| Q | Sell all cargo at Lantern Dock |
| R | Distress call when stranded (costs 10 He3, once per run) |
| M | Mute · Enter: launch / play again |

## What is new in this game

- **Salvage**: three derelict hulks drift through the belt. Hold E beside one to strip it — credits and relics — but they drift, so you chase them.
- **Anomalies**: four worlds hide a choice. Survey one and the run pauses for a decision with a real price: rescue a survivor, sample the spores, take the shrine's relic, board the wreck. Every choice changes the next move.
- **Contracts**: Lantern Dock posts three contracts (Cold Trail, Wreck Hunter, Relic Run). Finish one for bonus credits.
- **The comet**: a comet sweeps the belt on a fixed path. Fly its tail to scoop free helium-3 — the debris stings.
- **The beacon's question**: surveying the Pale Beacon asks whether to transmit its chart home (victory) or keep its secret (+5 relics, and the run goes on).
- **Fuel as a decision**: every burn costs; running dry strands you unless you call for rescue.
- **Hazards**: 26 drifting asteroids, a solar flare every 78 s, star gravity and star contact heat.
- **Discovery log**: every survey, salvage, trade, choice and warning is written to the ship's log.
- **Minimap** of the whole Reach, live survey + salvage counters, fuel + hull gauges, scan bar, contract tracker.
- **Win**: survey 12/12 and answer the beacon. **Lose**: hull 0, or fuel 0 with no rescue.
- **Sound**: fully synthesized WebAudio SFX (thrust hum, scan ping, discovery chime, alarm) — no audio files.
- **Deterministic**: seeded RNG (mulberry32, seed 1), no clock in the simulation, no network at runtime.
- **Screenshots**: 4 staged, deterministic renders via `?shot=start|flight|salvage|beacon&seed=1`.

## Structure (one job per file)

- `game/src/config.js` — constants, the 12 worlds, derelicts, comet, upgrades and prices
- `game/src/random.js` — seeded RNG (`mulberry32`)
- `game/src/world.js` — simulation: physics, scanning, salvage, comet, economy, hazards, win/lose
- `game/src/anomalies.js` — the four anomaly choices and their effects
- `game/src/contracts.js` — the three Lantern Dock contracts and their progress
- `game/src/log.js` — discovery log
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — canvas drawing: space, worlds, derelicts, comet, ship, HUD, minimap, screens
- `game/src/audio.js` — WebAudio synth SFX
- `game/src/shots.js` — deterministic staged screenshots (`?shot=`)
- `game/src/main.js` — boot and fixed-step game loop
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — tiny static server for local play

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
