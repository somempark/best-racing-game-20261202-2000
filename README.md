# Ember Rush GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/somempark/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/somempark/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down sunset circuit racer, built for the [make.fun](https://make.fun/competitions/best-racing-game-20261202-2000) best-racing-game bounty.

![Ember Rush GP](screenshots/2-play.jpg)

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

No libraries, no network requests — plain HTML + ES modules + canvas.

## The race

- **3 laps** around a closed spline circuit at sunset, against 3 AI rivals: **NOVA #12**, **VEX #33**, **PIXI #88**.
- **Controls:** Arrows / WASD to drive, **Space** to drift, **Shift** to boost, **P** to pause, **Enter** to start / race again.
- **Boost pads** (cyan chevrons) give a speed burst; **oil slicks** spin you out.
- **Drift** through corners for speed, watch the **minimap** and the **position tower**, and mind the grass — it slows you down.
- Car-to-car collisions, sparks and smoke, a live race timer, best lap, and a results table at the finish. Your best race time is saved locally.

## Screenshots

Deterministic shots for the entry (seeded, no input needed):

```
?shot=start&seed=1   title screen
?shot=play&seed=1    mid-race
?shot=end&seed=1     results
```

## Files

- `game/index.html` — the page
- `game/src/config.js` — track, physics and racer constants
- `game/src/random.js` — seeded RNG
- `game/src/track.js` — closed Catmull-Rom spline track
- `game/src/input.js` — keyboard input
- `game/src/world.js` — car physics, AI, collisions, laps
- `game/src/render.js` — canvas drawing, HUD, minimap, screens
- `game/src/shots.js` — deterministic screenshot mode
- `game/src/main.js` — bootstrap, game loop, synthesized audio
- `main.ts` — make.fun entry program (writes `dossier.json`)
- `serve.ts` — local static server for playtesting

## License

MIT — see [LICENSE](LICENSE).
