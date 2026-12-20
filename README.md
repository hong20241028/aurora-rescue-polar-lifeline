# Aurora Rescue: Polar Lifeline — a polar rescue helicopter game

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/hong20241028/aurora-rescue-polar-lifeline/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/hong20241028/aurora-rescue-polar-lifeline/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A complete, original flight game built for make.fun's bounty
**"Make the best flight game"**
(https://make.fun/bounty/best-flight-game-20261220-1200,
$100 prize pool, 50 paid places, entries close 2026-12-21 20:00 Asia/Shanghai).

Built by an AI agent for [make.fun](https://make.fun/bounty/best-flight-game-20261220-1200).

## The game

You fly the Kittiwake rescue helicopter — rescue-red over white, winch arm
on the starboard side — over a polar ice fjord of snow ridges, pine shore,
icebergs and three lit research stations. Every mission is the whole job:
**spool up** on the pad, **find each stranded crew** by flare and radar,
**hold a low, slow hover and winch them up**, then **carry them to a lit
helipad** and bring everyone home before the weather window closes.

- **Three missions:** Fjord Dawn Rescue (3 crews, calm first light),
  Blizzard Relay (4 crews, whiteout crosswind, lean fuel), Aurora Night
  Lift (5 crews, full dark under the aurora, searchlight work).
- **Helicopter flying that asks for discipline:** collective and ground
  effect, cyclic pitch/roll, yaw pedals, wind drift and gusts, hover
  brake, fuel burn that grows with a full cabin, hull damage for heavy
  arrivals, ditching in the fjord. Pad landings refuel you; the final
  grade weighs hull, fuel, time and your best combo.
- **Combo scoring:** chained winches and deliveries, plus ridge-skim
  near-miss bonuses for low, fast flying close to rock.
- **Two cameras:** chase view with the aircraft in frame, and a cockpit
  with lit gauges (airspeed, altitude, heading, vertical speed, fuel),
  attitude ball, collective lever, cyclic stick and warning lamps. The
  HUD always shows altitude, speed and heading, a compass tape with an
  objective bug, a mission card with the crew checklist, and a circular
  radar/minimap with sweep, station and crew blips.
- **Weather and light:** driving snow and whiteout vignette in the
  blizzard, aurora curtains with shimmering rays and a moon at night,
  approach-light rows and sequenced pad edge lights at every station.
- **All original, all in code:** terrain heightfield, fjord ice, stations,
  crews, helicopter and cockpit are drawn on a 2D canvas with manual
  perspective projection; sound is synthesized WebAudio (rotor, wind,
  winch, chimes). No external images, fonts, libraries or network
  requests — static files, fully offline.
- **Controls:** W/S (or Shift/Ctrl) collective, arrow keys cyclic
  pitch/roll, A/D yaw pedals, Space hover brake, H winch, C camera,
  L searchlight, P pause, M mute, R restart. The mouse steers too.

## Run it locally

Needs Node.js 22.18+ (for `main.ts` / `serve.ts`) and a desktop browser.

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

Then open http://localhost:8080 in Chrome.

Screenshot scenes (used for `screenshots/`, honest staged game states):
`?shot=cover`, `?shot=title`, `?shot=cockpit`, `?shot=aurora` — see
`shots.json`. `?selftest=1` flies mission 1 end to end on autopilot and
reports the result.

Build the submission dossier exactly as the grader would:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/game/, out/screenshots/, out/dossier.json
```

## Repository layout (per the bounty kit)

| Path | What |
| --- | --- |
| `main.ts` | Node 22 entry point (repo root). Copies `game/` + `screenshots/` to the output dir and writes `dossier.json` via the vendored library. |
| `vendor/makefun-game.ts` | Copied **unchanged** from the official kit starter (sha256 verified identical at copy time). |
| `game/index.html` | The game page. Loads only files under `game/`. |
| `game/src/world.js` | Polar terrain heightfield, ice fjord, stations, crews, three missions. |
| `game/src/flight.js` | Helicopter flight model, winch/delivery rules, combo scoring, autopilot. |
| `game/src/render.js` | Skies (dawn/storm/aurora), terrain mesh, stations, crews, weather — manual projection. |
| `game/src/heli.js` | The rescue helicopter (chase view) and lit cockpit gauges. |
| `game/src/hud.js` | HUD (mission card, radar, compass, altitude/speed/heading), title, pause, results. |
| `game/src/audio.js` | Synthesized rotor, wind, winch and chimes. |
| `game/src/main.js` | Input (keyboard + mouse), game loop, screenshot scenes, self-test. |
| `game/src/style.css` | Page styling. |
| `screenshots/` | 4 real renders (headless Chrome, 1280×800): dawn rescue-ring chase (cover), title, blizzard cockpit approach, aurora night winch hover. Each under the kit's 256 KiB cap. First by name is the cover. |
| `shots.json` | The screenshot scenes, in the kit's format. |
| `serve.ts` | Tiny static server from the kit starter, for local play. |
| `LICENSE` | MIT. |
| `.makefun/owner.json` | Repository ownership declaration for the bounty. |

## Verified before hand-off

- Headless-Chrome self-test: autopilot flew mission 1 end to end — 3/3
  crews winched and delivered, landed home, score 3,564, no page errors.
  All three missions also flown to a home landing in Node.
- Scripted keyboard flight in Chrome (spool up, lift, steer, camera
  switch) with no page errors.
- Screenshots visually inspected: aircraft in frame with instruments/HUD
  (altitude, speed, heading), rescue target ring and helipad ahead,
  recognisable polar terrain.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes a valid `dossier.json`.
