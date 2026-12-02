// Ember Rush GP — make.fun entry point (Node 22, standard library only).
//
// This is my own build of the entry program for the best-racing-game bounty:
// it hands in the game/ folder (plain static files a desktop browser loads
// offline: game/index.html and its ES modules, no library, no network request),
// plus screenshots/, and writes /output/dossier.json, the summary the judge
// reads, using the vendored make.fun library.
//
// The game itself: a top-down sunset circuit racer. Three laps around a closed
// spline circuit against three AI rivals (NOVA, VEX, PIXI), with boost pads,
// oil slicks, arcade drift, a live minimap and a results table. Screenshots are
// taken deterministically with ?shot=start|play|end&seed=1 (see game/src/shots.js).
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME_NAME = 'Ember Rush GP';
const GAME_VERSION = '2.0.0-rebuild';

// ---- pre-flight: fail fast with a plain message when the entry is incomplete ----
function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens)');
  }
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds the 3 screenshots, first by name is the cover)');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.') && /\.(png|jpe?g)$/i.test(n));
    if (shots.length === 0) problems.push('screenshots/ holds no PNG or JPEG image');
    if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (max 4)`);
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    }
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  console.error(`${GAME_NAME} ${GAME_VERSION}: entry is incomplete:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  // The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
  // bytes; the others refuse an entry the scorer would refuse (more than 4
  // screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
  // game files, in all, or a path under game/ over 1000 bytes).
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const shotCount = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length;
    console.log(`${GAME_NAME} ${GAME_VERSION}: dossier written (${shotCount} screenshots, ${dossier.length} bytes).`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at its first refusal; the message names the file and
    // the cap it broke. A local run is where you read this before submitting.
    console.error(`${GAME_NAME}: no dossier.json written: ${err.message}`);
    // Extra context: list what is actually in game/ + screenshots/ so the fix is obvious.
    const gameFiles = readdirSync(join(out, 'game'), { recursive: true });
    console.error(`  game/ holds ${gameFiles.length} entries; screenshots/ holds ${readdirSync(join(out, 'screenshots')).join(', ')}`);
    process.exitCode = 1;
  }
}
