// Ember Rush GP — bootstrap, fixed-timestep loop, screens and synthesized audio.
// Written fresh in this session.
import { CANVAS } from './config.js';
import { makeRng } from './random.js';
import { Track } from './track.js';
import { Input } from './input.js';
import { Race } from './world.js';
import { Renderer, fmtTime } from './render.js';
import { shotParams, applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS.w;
canvas.height = CANVAS.h;

const track = new Track();
const rng = makeRng((Math.random() * 1e9) | 0);
let race = new Race(track, rng);
const renderer = new Renderer(canvas);
const input = new Input();
input.attach();

// ---- audio: tiny WebAudio synth (engine hum + beeps), created on first gesture ----
let audioCtx = null;
let engineOsc = null;
let engineGain = null;
function ensureAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audioCtx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = audioCtx.createGain();
    engineGain.gain.value = 0;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineOsc.start();
  } catch {
    audioCtx = null;
  }
}
function beep(freq, dur = 0.14) {
  if (!audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.18, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + dur);
}
function setEngine(speed, boosting) {
  if (!audioCtx || !engineOsc) return;
  const target = 55 + Math.abs(speed) * 0.32 + (boosting ? 40 : 0);
  engineOsc.frequency.setTargetAtTime(target, audioCtx.currentTime, 0.08);
  const vol = race.state === 'racing' ? 0.05 : 0.0;
  engineGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
}

// ---- main loop (fixed timestep, 60 Hz) ----
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let lastBeat = '';
function frame(now) {
  const dtMs = Math.min(100, now - last);
  last = now;
  acc += dtMs / 1000;
  // Title / countdown / results keys.
  if (input.hit('Enter')) {
    ensureAudio();
    if (race.state === 'title' || race.state === 'finished') {
      if (race.state === 'finished') {
        const best = Number(localStorage.getItem('ember-rush-best') || 0);
        const t = race.player.finishTime ?? race.time;
        if (t > 0 && (best === 0 || t < best)) localStorage.setItem('ember-rush-best', String(t));
        race = new Race(track, makeRng((Math.random() * 1e9) | 0));
      }
      race.startCountdown();
      beep(440);
    }
  }
  if (input.hit('p', 'P', 'Escape')) {
    if (race.state === 'racing') race.state = 'paused';
    else if (race.state === 'paused') race.state = 'racing';
  }
  // Countdown beeps.
  if (race.state === 'countdown') {
    const beat = race.countdownShown;
    if (beat && beat !== lastBeat) {
      beep(beat === 'GO!' ? 880 : 440, beat === 'GO!' ? 0.3 : 0.14);
      lastBeat = beat;
    }
  }
  while (acc >= STEP) {
    race.update(STEP, input.drive(), false);
    acc -= STEP;
  }
  setEngine(race.player.speed, race.player.boostTimer > 0);
  renderer.render(race, track, input);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- screenshot mode: deterministic state, rendered once, loop frozen ----
const params = shotParams();
if (params) {
  const shotRng = makeRng(params.seed);
  race = new Race(track, shotRng);
  applyShot(race, shotRng, params);
  // Render the frozen frame immediately so headless capture sees it.
  renderer.camX = race.player.x - CANVAS.w / 2;
  renderer.camY = race.player.y - CANVAS.h / 2;
  renderer.render(race, track, input);
  document.title = `Ember Rush GP — shot ${params.shot}`;
} else {
  requestAnimationFrame(frame);
}

// Expose a little debug handle (handy for playtesting, harmless in the build).
window.__emberRush = { race, track, fmtTime };
