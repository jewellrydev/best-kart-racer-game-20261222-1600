# Tidewheel Grand Prix — Outrun the Flood That Eats the Track

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun rank](https://make.fun/badge/jewellrydev/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun reward](https://make.fun/badge/jewellrydev/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

The harbour city sank, so its racers kept racing. **Tidewheel Grand Prix** is a
pseudo-3D kart racer on the flooded streets of a drowned coastal city, and its
signature mechanic is the sea itself: **every lap the water rises**. Low
corners drown and drag your kart down, a wall of water chases the whole pack
from behind, and once the flood is high enough a floating pontoon shortcut
opens through the deepest stretch — the hazard becomes the fastest line on the
track, if you dare take it.

## Content volume

- **24 named circuits in 6 cups** — Lantern, Harbor, Reef, Storm, Ember and
  Abyss Cups, four races each: Lantern Market Mile, Ferry Slip Sprint,
  Tidegate Steps, Mangrove Boardwalk, Container Canyon, Crane Shadow Circuit,
  Black Canal Run, Drydock Descent, Coral Causeway, Anemone Alley, Pearl
  Diver's Loop, Sunken Chapel GP, Breakwater Brawl, Squall Line Speedway,
  Lightning Flats, Monsoon Market, Ashfall Ascent, Lava Tube Laps, Steam Vent
  Slalom, Obsidian Shore, Buoy Lantern Mile, Drowned Observatory, Whalefall
  Hollow and The Last Lighthouse. Every circuit has its own palette, landmark
  (beached ferries, gantry cranes, a whale's ribcage arch, the last working
  lighthouse…), flood share and layout.
- **16 named racers** with speed/acceleration/handling/weight stats and
  personalities — Mira Voss, Captain Brine, Pico Fen, Ada Quill, Rocco Marlin,
  Sable Inouye, Old Tam Okafor, Lena Krill, Boris Tidewell, Ines Coral, Hugo
  Sleet, Nia Mangrove, Viktor Ash, Tessa Buoy, Marco Lagoon and Wren
  Holloway — all 16 on the grid in every race.
- **12 items** from floating lantern crates, drawn comeback-weighted by race
  position (leaders get defence, the tail gets the miracles): Tide Boost,
  Lantern Shield, Kelp Slick, Homing Lantern, Tide Bomb, Anchor Magnet, Fog
  Ghost, Springboard Buoy, Harbour Anchor (chains the leader), Comet Star,
  Drydock Repair and the Decoy Lantern.
- **9 surfaces** (harbour asphalt, wet cobbles, tidegate concrete, boardwalk
  planks, breakwater stone, drydock steel, coral sand, volcanic ash, obsidian
  glass) and **8 weather/time conditions** (golden hour, clear noon, sea mist,
  overcast squall, dusk patrol, ash haze, monsoon rain, lantern night), each
  changing grip and how fast the flood climbs.
- **120 medals** in 10 families × 12 tiers (First Splash, Podium Lantern,
  Golden Buoy, Flood Dodger, Drift Lantern, Slipstream Saint, Item Alchemist,
  Shortcut Cartographer, Clean Hull, Comeback Current), with a medal cabinet
  screen and persistent profile.
- **3 difficulties** (Slack Tide, Rising Tide, Spring Tide), **3 modes**
  (Grand Prix championship with points across a cup, Single Race, Time Trial),
  championship points table, podium ceremony and full 16-place results.

## How it plays

- **Drift with intent**: hold SHIFT through a corner to charge the drift
  meter (white → amber → teal), release for a boost sized by your drift.
- **Slipstream**: sit in a rival's wake to charge a slingshot overtake.
- **The flood**: the meter shows water level and how many kart-lengths the
  wall is behind you. Flooded road slows you unless you boost, ghost or star
  through it; the floating shortcut only floats from lap 2.
- **Items create comebacks**: homing lanterns, tide bombs, an anchor for the
  leader, a star for the tail — hits spin you exactly once, shields eat one
  hit, and weight decides who wins a bump.
- HUD: lap counter with race clock and best lap, position tower with gaps,
  circuit minimap with every kart, item slot, speedometer, drift charge and a
  live event ticker.

## Controls

| Input | Action |
|---|---|
| ← → or A / D | steer |
| ↑ or W | accelerate |
| ↓ or S | brake |
| SHIFT (hold, then release) | drift, then drift-boost |
| SPACE or E | use item |
| P | pause / help |
| M | mute |
| ESC | back to menu |
| Mouse | click menus and circuit cards; hold to drive (left/right steers, top uses item, bottom drifts) |

## Run it

Static files, no build step, no network. Serve the `game/` folder with any
static HTTP server and open it in desktop Chrome:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

Screenshot scenes are deterministic: `?shot=start|play|map|end&seed=20261222`.

## Structure

- `game/index.html` — page shell and canvas.
- `game/src/data.js` — every content table: cups, 24 circuits, 16 racers, 12
  items, 9 surfaces, 8 weathers, difficulties, points, 120 medals.
- `game/src/track.js` — seeded circuit builder: segment loop, curves, hills,
  flooded sections, floating shortcut, props, item-box rows.
- `game/src/race.js` — simulation: physics, drift boost, slipstream, flood
  wall and rising water, items, AI rivals, laps, places, points.
- `game/src/render.js` — pseudo-3D road renderer, skyline, props, karts, HUD.
- `game/src/ui.js` — title, cup/circuit/racer select wall, medal cabinet,
  results podium, pause.
- `game/src/audio.js` — guarded WebAudio synth (engine, chimes, splashes).
- `game/src/rng.js` — deterministic seeded randomness.
- `game/src/main.js` — boot, keyboard/mouse input, screen flow, profile,
  screenshot scenes.
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via
  `vendor/makefun-game.ts`. It is not a server; it exits 0.

MIT licensed. All names, art, sounds and circuits are original.
