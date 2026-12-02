// Deterministic screenshot mode: ?shot=start|play|end&seed=N.
// Runs the race simulation synchronously on load so headless Chrome captures a
// finished frame. Written fresh in this session for Ember Rush GP.
import { makeRng } from './random.js';

export function shotParams() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  const seed = Number(q.get('seed') || '1');
  return { shot, seed };
}

// Drive the whole race headlessly at a fixed timestep until it ends
// (or a step cap), with the player on autopilot so it stays deterministic.
export function simulateRace(race, rng, seconds, autopilotPlayer) {
  const dt = 1 / 60;
  const steps = Math.floor(seconds / dt);
  const drive = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false };
  for (let i = 0; i < steps; i++) {
    if (race.state === 'finished') break;
    race.update(dt, drive, autopilotPlayer);
  }
}

export function applyShot(race, rng, params) {
  if (!params) return false;
  const { shot, seed } = params;
  const shotRng = makeRng(seed);
  if (shot === 'start') {
    race.state = 'title';
    return true;
  }
  if (shot === 'play') {
    race.startCountdown();
    // Skip the countdown instantly, then race ~18 seconds with autopilot.
    race.state = 'racing';
    race.countdownShown = '';
    simulateRace(race, shotRng, 18, true);
    race.state = 'racing';
    return true;
  }
  if (shot === 'end') {
    race.startCountdown();
    race.state = 'racing';
    race.countdownShown = '';
    simulateRace(race, shotRng, 240, true);
    race.state = 'finished';
    // If the cap stopped the race early, force plausible finish times.
    race.cars.forEach((car, i) => {
      if (!car.finished) {
        car.finished = true;
        car.finishTime = race.time + i * 2.4;
      }
    });
    if (race.finishOrder.length === 0) race.finishOrder = race.standings();
    return true;
  }
  return false;
}
