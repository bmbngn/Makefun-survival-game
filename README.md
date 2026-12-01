# Tidehollow — Survive the Island

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/bmbngn/Makefun-survival-game/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/bmbngn/Makefun-survival-game/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

A castaway survival game built for the [make.fun](https://make.fun/c/best-survival-game-20261130-2200) "Make the best survival game" bounty. You wash up on Tidehollow, a procedural island, with five days to live through: gather by day, keep the fire fed by night, and don't let the wolves get you.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network requests, no build step — the whole game is static files.

**Goal:** survive all 5 days. Health and hunger are always ticking down; the island provides, but only if you work for it.

- **Move:** WASD / arrow keys (touch joystick on mobile)
- **Gather:** hold E near wood, stone, berries and driftwood
- **Attack:** Space (fend off wolves with your spear)
- **Eat:** Q — **Cook:** C — **Feed the fire:** F
- **Craft:** 1 campfire, 2 shelter, 3 spear
- **Start:** Enter

## What is in the game

- A procedural island: beaches, forest, rocks and a pond, different every run
- A full day/night cycle — nights are dark, cold, and the wolves come out
- Health and hunger readouts, a small inventory, gathering and crafting
- Something built that matters: the campfire keeps you warm and keeps the wolves back, the shelter lets you rest, the spear lets you fight
- A threat on screen: wolves hunt at night, and hunger hunts all day
- Original art and synthesized WebAudio sound, all made for this game

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts` (copied from the kit unchanged). Outside the grader, set `MAKEFUN_OUTPUT_DIR` to stand in for `/output`.

## License

MIT — see [LICENSE](LICENSE).
