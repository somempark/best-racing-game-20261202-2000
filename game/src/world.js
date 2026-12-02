// The race itself, with no drawing and no browser in it: four cars on the circuit,
// arcade handling with drift, laps and checkpoints, boost pads and oil slicks,
// positions, race timing and particles. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import { BOOST_PADS, CAR, LAPS, OIL_SLICKS, RACERS, STEP, TRACK_HALF_WIDTH } from './config.js';
import { createTrack } from './track.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_BUMP = 4;
export const EVENT_BOOST = 8;
export const EVENT_OIL = 16;
export const EVENT_COUNTDOWN = 32;

const CHECKPOINTS = [0.25, 0.5, 0.75];
const MAX_PARTICLES = 240;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Speed a car should carry into a bend of this sharpness (px/s). */
function cornerSpeed(curve) {
  if (curve < 0.02) return CAR.maxSpeed;
  if (curve < 0.05) return 470;
  if (curve < 0.09) return 360;
  return 270;
}

/** Steer a car toward a point ahead on the track; returns -1..1. */
function steerToward(car, tx, ty) {
  const want = Math.atan2(ty - car.y, tx - car.x);
  const d = wrapAngle(want - car.angle);
  return Math.max(-1, Math.min(1, d * 2.2));
}

export function createWorld(random) {
  const track = createTrack();
  const cars = [];
  for (let i = 0; i < RACERS.length; i += 1) {
    cars.push({
      index: i,
      racer: RACERS[i],
      x: 0, y: 0, angle: 0,
      speed: 0, vx: 0, vy: 0,
      sample: 0, dist: 0, offTrack: false,
      lap: 1, progress: 0, checkpoints: 0,
      finished: false, finishTime: 0,
      boost: 0, oil: 0, bumpCooldown: 0,
      lateral: (i - 1.5) * 34,
      skill: 0.94 + random() * 0.1,
      padCooldown: 0, oilCooldown: 0,
      drift: 0,
    });
  }
  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 4, kind: 0 });
  }
  const state = {
    cars, particles, track,
    phase: 'countdown',
    countdown: 3.999,
    time: 0,
    bestLap: 0,
    lapStart: 0,
    results: [],
    countdownBeep: 3,
  };

  function placeOnGrid() {
    // Grid: two rows behind the start line, player at the back (the chase is the fun).
    const order = [3, 2, 1, 0];
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const car = cars[order[row * 2 + col]];
        const s = track.samples - 14 - row * 16;
        const p = track.at(s);
        const h = track.heading[s];
        const nx = Math.cos(h + Math.PI / 2);
        const ny = Math.sin(h + Math.PI / 2);
        const side = col === 0 ? -42 : 42;
        car.x = p[0] + nx * side;
        car.y = p[1] + ny * side;
        car.angle = h;
        car.speed = 0; car.vx = 0; car.vy = 0;
        car.sample = s; car.dist = Math.abs(side);
        car.lap = 1; car.progress = 0; car.checkpoints = 0;
        car.finished = false; car.finishTime = 0;
        car.boost = 0; car.oil = 0; car.bumpCooldown = 0;
        car.padCooldown = 0; car.oilCooldown = 0; car.drift = 0;
      }
    }
  }

  function reset() {
    placeOnGrid();
    for (const p of particles) p.active = false;
    state.phase = 'countdown';
    state.countdown = 3.999;
    state.countdownBeep = 3;
    state.time = 0;
    state.bestLap = 0;
    state.lapStart = 0;
    state.results = [];
  }

  function freeParticle() {
    for (let i = 0; i < particles.length; i += 1) if (!particles[i].active) return particles[i];
    return null;
  }

  function spawnSmoke(x, y, kind) {
    const p = freeParticle();
    if (p === null) return;
    p.active = true;
    p.x = x; p.y = y;
    p.vx = (random() - 0.5) * 40;
    p.vy = (random() - 0.5) * 40 - 20;
    p.life = 0; p.max = 0.5 + random() * 0.4;
    p.size = 5 + random() * 7;
    p.kind = kind;
  }

  function spawnSparks(x, y) {
    for (let i = 0; i < 6; i += 1) {
      const p = freeParticle();
      if (p === null) return;
      p.active = true;
      p.x = x; p.y = y;
      const a = random() * Math.PI * 2;
      const s = 120 + random() * 160;
      p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.life = 0; p.max = 0.25 + random() * 0.2;
      p.size = 2 + random() * 2;
      p.kind = 2;
    }
  }

  function stepParticles(dt) {
    for (const p of particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.max) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  /** Move one car one step. throttle -1..1, steer -1..1 (player) or autopilot (rivals). */
  function driveCar(car, dt, throttle, steer) {
    const onRoad = car.dist <= TRACK_HALF_WIDTH - 6;
    car.offTrack = !onRoad;
    let maxSpeed = CAR.maxSpeed;
    if (car.boost > 0) { maxSpeed += 260; car.boost -= dt; }
    if (!onRoad) maxSpeed = CAR.offTrackMax;
    if (car.oil > 0) car.oil -= dt;

    if (throttle > 0) car.speed += CAR.accel * throttle * dt * (car.speed < 0 ? 2.2 : 1);
    else if (throttle < 0) {
      if (car.speed > 30) car.speed += CAR.brake * throttle * dt;
      else car.speed += CAR.accel * 0.55 * throttle * dt;
    }
    // Drag and rolling resistance; grass drags harder.
    car.speed -= car.speed * (onRoad ? 0.22 : 0.85) * dt;
    if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 900 * dt);
    if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;

    const grip = car.oil > 0 ? CAR.driftGrip * 0.5 : (Math.abs(steer) > 0.7 && Math.abs(car.speed) > 380 ? CAR.driftGrip : CAR.grip);
    const speedFactor = Math.min(1, Math.abs(car.speed) / 320);
    car.angle += steer * CAR.turnRate * speedFactor * dt * (car.speed < 0 ? -1 : 1);
    car.drift = Math.abs(steer) > 0.7 && Math.abs(car.speed) > 380 ? 1 : 0;

    const dirX = Math.cos(car.angle);
    const dirY = Math.sin(car.angle);
    const targetVx = dirX * car.speed;
    const targetVy = dirY * car.speed;
    const k = Math.min(1, grip * dt);
    car.vx += (targetVx - car.vx) * k;
    car.vy += (targetVy - car.vy) * k;
    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Drift smoke from the rear wheels.
    if (car.drift && random() < 0.6) {
      const bx = car.x - dirX * CAR.length * 0.4;
      const by = car.y - dirY * CAR.length * 0.4;
      spawnSmoke(bx, by, 0);
    }
    if (car.boost > 0 && random() < 0.8) {
      const bx = car.x - dirX * CAR.length * 0.55;
      const by = car.y - dirY * CAR.length * 0.55;
      spawnSmoke(bx, by, 1);
    }
    if (!onRoad && Math.abs(car.speed) > 120 && random() < 0.5) {
      spawnSmoke(car.x, car.y, 0);
    }
    if (car.bumpCooldown > 0) car.bumpCooldown -= dt;
    if (car.padCooldown > 0) car.padCooldown -= dt;
    if (car.oilCooldown > 0) car.oilCooldown -= dt;
  }

  /** The rival brain: chase a point ahead on the racing line, brake for corners. */
  function autopilot(car, dt) {
    const look = 26 + Math.abs(car.speed) * 0.06;
    const target = Math.floor(car.sample + look) % track.samples;
    const p = track.at(target);
    const h = track.heading[target];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const tx = p[0] + nx * car.lateral;
    const ty = p[1] + ny * car.lateral;
    const steer = steerToward(car, tx, ty);
    const curve = track.maxCurveAhead(car.sample, 55);
    let want = cornerSpeed(curve) * car.skill;
    // Rubber band: a rival far behind the player hurries, one far ahead eases off.
    const player = cars[0];
    const gap = raceScore(player) - raceScore(car);
    if (gap > 900) want *= 1.07;
    else if (gap < -900) want *= 0.96;
    const throttle = car.speed < want ? 1 : (car.speed > want + 60 ? -0.6 : 0.25);
    return { throttle, steer };
  }

  /** One number for "how far through the race": finish time first, then lap and progress. */
  function raceScore(car) {
    return car.finished ? 200000 - car.finishTime : car.lap * track.samples + car.progress;
  }

  function updateProgress(car) {
    const near = track.nearest(car.x, car.y, car.sample);
    car.sample = near.index;
    car.dist = near.dist;
    // Progress only moves forward; a spin or a shortcut never counts backwards.
    const forward = (near.index - car.progress + track.samples) % track.samples;
    if (forward < track.samples / 2) car.progress = near.index;
    const frac = car.progress / track.samples;
    while (car.checkpoints < CHECKPOINTS.length && frac >= CHECKPOINTS[car.checkpoints]) car.checkpoints += 1;
  }

  function crossStart(car) {
    // Crossed the start line with every checkpoint passed: a lap is done.
    if (car.progress < track.samples * 0.08 && car.checkpoints === CHECKPOINTS.length) {
      car.checkpoints = 0;
      car.progress = 0;
      return true;
    }
    return false;
  }

  function checkPadsAndOil(car) {
    if (car.padCooldown <= 0) {
      for (const pad of BOOST_PADS) {
        if (Math.abs(car.sample - pad) < 6) {
          car.boost = 1.1;
          car.padCooldown = 2;
          return EVENT_BOOST;
        }
      }
    }
    if (car.oilCooldown <= 0) {
      for (const slick of OIL_SLICKS) {
        if (Math.abs(car.sample - slick) < 5) {
          car.oil = 1.4;
          car.oilCooldown = 3;
          return EVENT_OIL;
        }
      }
    }
    return 0;
  }

  function collideCars() {
    let events = 0;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 52;
        if (d > 0 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg; b.speed = avg;
          if (a.bumpCooldown <= 0 || b.bumpCooldown <= 0) {
            spawnSparks((a.x + b.x) / 2, (a.y + b.y) / 2);
            a.bumpCooldown = 0.5; b.bumpCooldown = 0.5;
            events |= EVENT_BUMP;
          }
        }
      }
    }
    return events;
  }

  function positions() {
    const order = [...cars].sort((a, b) => raceScore(b) - raceScore(a));
    return order.map((car) => car.index);
  }

  /**
   * One fixed step. During the countdown the cars hold still; during the race the
   * player drives with `throttle`/`steer` and the rivals drive themselves.
   */
  function step(dt, throttle, steer) {
    let events = 0;
    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      if (Math.ceil(state.countdown) !== before && state.countdown > 0) events |= EVENT_COUNTDOWN;
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.time = 0;
        state.lapStart = 0;
        events |= EVENT_COUNTDOWN;
      }
      stepParticles(dt);
      return events;
    }
    if (state.phase !== 'race') {
      stepParticles(dt);
      return events;
    }
    state.time += dt;
    for (const car of cars) {
      if (car.finished) continue;
      if (car.index === 0) driveCar(car, dt, throttle, steer);
      else {
        const cmd = autopilot(car, dt);
        driveCar(car, dt, cmd.throttle, cmd.steer);
      }
      updateProgress(car);
      events |= checkPadsAndOil(car);
      if (crossStart(car)) {
        if (car.lap === LAPS) {
          car.finished = true;
          car.finishTime = state.time;
          state.results.push({ index: car.index, time: state.time });
          if (car.index === 0) events |= EVENT_FINISH;
        } else {
          car.lap += 1;
          const lapTime = state.time - state.lapStart;
          state.lapStart = state.time;
          if (car.index === 0) {
            if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
            events |= EVENT_LAP;
          }
        }
      }
    }
    events |= collideCars();
    stepParticles(dt);
    // If the player has finished, the rest of the field gets 15 seconds to join
    // them; anyone still out there is scored at the clock when time runs out.
    const player = cars[0];
    if (player.finished && state.time > player.finishTime + 15) {
      for (const car of cars) {
        if (!car.finished) {
          car.finished = true;
          car.finishTime = state.time;
          state.results.push({ index: car.index, time: state.time });
        }
      }
    }
    if (state.results.length === cars.length) {
      state.phase = 'over';
      events |= EVENT_FINISH;
    }
    return events;
  }

  reset();
  return { state, track, reset, step, positions, raceScore };
}
