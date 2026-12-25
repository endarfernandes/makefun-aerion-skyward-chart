# AERION: Skyward Chart

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/endarfernandes/makefun-aerion-skyward-chart/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/endarfernandes/makefun-aerion-skyward-chart/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

An open-world sky-isle voyage. You are the chart-keeper of Aerion, a chain of
nine floating isles above a sea of cloud. The storm season is coming and five
isles have drifted off the chart: sail and walk the old sky-routes, re-anchor
each isle, recover the twelve star-chart fragments, and make the chart true
again.

![Sailing the cloud gap toward Vesper Spire](screenshots/1-cover.jpg)

## Play

Open `game/index.html` in any desktop browser — it runs from `file://` or any
static host, with no build step, no network requests and no external assets.
Or serve it locally:

```sh
node serve.ts          # then open the printed local address
```

Hand-in program (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Walk and steer (turn-then-move) |
| Shift | Sprint (stamina) |
| E | Talk, board or dock the sky-skiff, drop an anchor |
| W / S while sailing | Sail / brake and reverse |
| A / D while sailing | Steer the skiff |
| M | Open or close the Skyward Chart |
| H | Help |
| N | Sound on/off |

## The world

- **Nine named isles** — Port Saffra, Ternwick Meadow, Lumen Falls, Vesper
  Spire, Aurelia Crown, Brinewatch Pines, Mistral Cay, Gullrock and Sirocco
  Shelf — each with its own terrain, landmark and signposts.
- **Two ways to travel.** Rope bridges cross where they stand; open cloud
  needs the sky-skiff. The chart plots a route over both and the minimap
  follows it.
- **Wind lane.** The prevailing NE wind is a real mechanic: sailing with it
  boosts thrust and top speed, sailing against it slows you down. The compass
  chevron, wind streaks and status readout all show it.
- **Five anchors, five harbour folk, twelve fragments.** A quest chain with
  dialogue, discovery banners and a completion state, plus optional isles
  that reward explorers.
- **Synth audio.** Wind, footsteps, sail flap, dialogue blips, discovery and
  anchor chimes are generated with WebAudio; nothing is downloaded.

![The Skyward Chart with route, legend and progress](screenshots/2-map.jpg)

## Source layout

One clear job per file under `game/src/`:

| File | Job |
| --- | --- |
| `config.js` | Palette tokens, tuning, small helpers |
| `world.js` | Isles, bridges, lanes, NPCs, signposts, fragments |
| `render.js` | Pseudo-3D projection and all world drawing |
| `player.js` | Hero, skiff, wind lane, camera |
| `quests.js` | Anchors, dialogue, discovery, completion |
| `ui.js` | HUD, chart, dialogue, title/help/pause cards |
| `audio.js` | WebAudio synth |
| `input.js` | Keyboard and mouse |
| `shots.js` | Deterministic screenshot staging (`?shot=cover|map|harbor|dusk`) |
| `main.js` | State and game loop |

The same seeded coastline ring shapes the terrain, cliffs, undersides and the
chart outline, so the map matches the world you sail.

## License

MIT — see [LICENSE](LICENSE).
