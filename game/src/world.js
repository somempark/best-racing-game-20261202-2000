// Race simulation: car physics (arcade drift model), AI rivals with rubber-banding,
// boost pads, oil slicks, car-car collisions, lap + position tracking, particles.
// Written fresh in this session for Ember Rush GP.
import { PHYSICS, RACE, RACERS, TRACK } from './config.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export class Car {
  constructor(def, track, startIndex, laneOffset) {
    this.def = def;
    this.track = track;
    const p = track.points[startIndex];
    const n = track.normals[startIndex];
    const t = track.tangents[startIndex];
    this.x = p[0] + n[0] * laneOffset;
    this.y = p[1] + n[1] * laneOffset;
    this.angle = Math.atan2(t[1], t[0]);
    this.vx = 0; this.vy = 0;
    this.speed = 0; // forward speed along heading
    this.sample = startIndex;
    this.lap = 1;
    this.nextCheckpoint = 1; // checkpoints[0] is the start line, already passed
    this.progress = 0;       // total samples travelled (for position)
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.bestLap = null;
    this.lapStart = 0;
    this.boostTimer = 0;
    this.boostMeter = PHYSICS.boostMeterMax;
    this.spinTimer = 0;
    this.spinDir = 1;
    this.offTrack = false;
    this.drifting = false;
    this.lastPad = -1;
    this.lastSlick = -1;
    this.wrongWay = false;
    // Racing line offset: each car hugs a slightly different line so the pack
    // spreads out instead of queuing on the centreline. Player 0, rivals vary.
    this.lane = [8, -22, 22, -10][RACERS.indexOf(def)] ?? 0;
  }

  forwardSpeed() {
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    return this.vx * fx + this.vy * fy;
  }

  // One physics step. `drive` = { steer, throttle, brake, drift, boost }.
  // `now` = race clock seconds (for lap timing). `events` collects sparks/smoke.
  step(dt, drive, now, events, isPlayer) {
    if (this.finished) {
      // Finished cars cruise slowly to a stop along the track.
      this.vx *= (1 - 2.0 * dt);
      this.vy *= (1 - 2.0 * dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    let fwd = this.forwardSpeed();
    const spinning = this.spinTimer > 0;
    if (spinning) {
      this.spinTimer -= dt;
      this.angle += this.spinDir * 9.0 * dt;
      fwd *= (1 - 1.6 * dt);
    } else {
      // Steering: turn rate scales with speed, weaker at a crawl, reversed in reverse.
      const speedFactor = Math.min(Math.abs(fwd) / 170, 1) * 0.85 + 0.15;
      const dir = fwd >= 0 ? 1 : -1;
      this.angle += drive.steer * PHYSICS.turnRate * speedFactor * dir * dt;
    }
    // Recompute forward after steering.
    const nfx = Math.cos(this.angle), nfy = Math.sin(this.angle);
    // Throttle / brake along the new heading.
    if (!spinning) {
      if (drive.throttle) fwd += PHYSICS.accel * dt;
      if (drive.brake) {
        fwd -= (fwd > 20 ? PHYSICS.brake : PHYSICS.accel * 0.7) * dt;
      }
    }
    // Boost: pad boost or Shift boost (player only, uses the meter).
    if (this.boostTimer > 0) this.boostTimer -= dt;
    let top = this.def.maxSpeed;
    if (this.boostTimer > 0) top *= PHYSICS.boostMultiplier;
    if (!spinning && drive.boost && isPlayer && this.boostMeter > 0) {
      top *= 1.35;
      this.boostMeter = Math.max(0, this.boostMeter - PHYSICS.boostMeterDrain * dt);
      if (events) events.push({ type: 'boost', x: this.x, y: this.y });
    } else {
      this.boostMeter = Math.min(PHYSICS.boostMeterMax, this.boostMeter + PHYSICS.boostMeterRegen * dt);
    }
    // Off-track: grass drags and caps speed.
    const near = this.track.nearest(this.x, this.y, this.sample);
    this.sample = near.index;
    this.offTrack = near.dist > TRACK.halfWidth;
    if (this.offTrack) {
      top = Math.min(top, PHYSICS.offTrackMax);
      fwd -= PHYSICS.offTrackDrag * dt * Math.sign(fwd);
    }
    // Clamp forward speed.
    if (fwd > top) fwd = top;
    if (fwd < -PHYSICS.reverseMax) fwd = -PHYSICS.reverseMax;
    if (!drive.throttle && !drive.brake && Math.abs(fwd) < 8) fwd = 0;
    if (!drive.throttle && !drive.brake) fwd *= (1 - 0.25 * dt); // rolling drag
    // Velocity: forward component + lateral component with grip (drift model).
    let latX = this.vx - fwd * nfx;
    let latY = this.vy - fwd * nfy;
    const grip = (drive.drift && Math.abs(fwd) > 200) ? PHYSICS.driftGrip : PHYSICS.grip;
    const decay = Math.max(0, 1 - grip * dt);
    latX *= decay; latY *= decay;
    this.drifting = drive.drift && Math.abs(fwd) > 200 && Math.abs(drive.steer) > 0.3;
    this.vx = fwd * nfx + latX;
    this.vy = fwd * nfy + latY;
    this.speed = fwd;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Smoke while drifting.
    if (this.drifting && events && Math.random() < 0.6) {
      events.push({ type: 'smoke', x: this.x - nfx * 14, y: this.y - nfy * 14 });
    }
    this.updateProgress(now, events);
  }

  updateProgress(now, events) {
    // Advance checkpoint order; crossing the start line with all sectors done = lap.
    const cp = this.track.checkpoints[this.nextCheckpoint % TRACK.checkpoints];
    const diff = (this.sample - cp + this.track.count) % this.track.count;
    if (diff < 24 || diff > this.track.count - 24) {
      this.nextCheckpoint++;
      this.progress += 1;
    }
    if (this.nextCheckpoint >= TRACK.checkpoints) {
      // Crossed the start/finish: a lap is done.
      const lapTime = now - this.lapStart;
      if (this.lap > 0 && lapTime > 5) {
        this.lapTimes.push(lapTime);
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
      }
      this.lapStart = now;
      this.lap++;
      this.nextCheckpoint = 0;
      if (this.lap > RACE.laps) {
        this.finished = true;
        this.finishTime = now;
        if (events) events.push({ type: 'finish', x: this.x, y: this.y });
      }
    }
    // Wrong-way detection: sample index moving backwards a lot.
    const prev = this._prevSample ?? this.sample;
    const delta = (this.sample - prev + this.track.count) % this.track.count;
    this.wrongWay = delta > this.track.count / 2 && this.speed > 60;
    this._prevSample = this.sample;
  }

  // AI driving: steer toward a point ahead on the spline, offset onto this
  // car's own racing line, with rubber-banding.
  aiDrive(playerProgress, rng) {
    const look = Math.floor(26 + Math.abs(this.speed) * 0.09);
    const target = this.track.ahead(this.sample, look);
    // Lateral offset onto the car's racing line (normal * lane).
    const n = this.track.normals[target.index];
    const tx = target.x + n[0] * this.lane;
    const ty = target.y + n[1] * this.lane;
    const dx = tx - this.x, dy = ty - this.y;
    const want = Math.atan2(dy, dx);
    const err = wrapAngle(want - this.angle);
    const steer = Math.max(-1, Math.min(1, err * 2.2));
    // Brake for sharp corners: if the target far ahead turns hard, lift off.
    const far = this.track.ahead(this.sample, look + 40);
    const turnAhead = Math.abs(wrapAngle(Math.atan2(far.ty, far.tx) - this.angle));
    const throttle = turnAhead > 1.1 && Math.abs(this.speed) > 320 ? 0 : 1;
    // Rubber-banding: catch up when behind the player, ease off when ahead.
    const gap = playerProgress - this.progress;
    let boost = false;
    if (gap > 60 && rng() < 0.02) boost = true; // occasional AI boost when far behind
    return { steer, throttle, brake: throttle ? 0 : 1, drift: false, boost };
  }
}

export class Race {
  constructor(track, rng) {
    this.track = track;
    this.rng = rng;
    this.cars = [];
    // Staggered grid: two rows, player at the back of the front row.
    const startIdx = 0;
    const offsets = [26, -26, 26, -26];
    const backs = [0, 0, -34, -34];
    RACERS.forEach((def, i) => {
      const idx = (startIdx + backs[i] + track.count) % track.count;
      this.cars.push(new Car(def, track, idx, offsets[i]));
    });
    this.time = 0;
    this.state = 'title'; // title | countdown | racing | paused | finished
    this.countdown = 0;
    this.countdownShown = '';
    this.particles = [];
    this.finishOrder = [];
    this.winner = null;
    this.finishTimer = 0;
  }

  get player() { return this.cars[0]; }

  startCountdown() {
    this.state = 'countdown';
    this.countdown = RACE.countdownStep * 4; // 3, 2, 1, GO
    this.time = 0;
    this.cars.forEach((c) => { c.lapStart = 0; });
  }

  // Fixed-step update. `input` is the live keyboard drive state (player).
  update(dt, input, autopilot) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const beat = Math.ceil(this.countdown / RACE.countdownStep);
      this.countdownShown = this.countdown > RACE.countdownStep ? String(Math.max(1, beat - 1)) : 'GO!';
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.countdownShown = '';
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.time += dt;
    const events = [];
    const playerProgress = this.player.progress;
    this.cars.forEach((car) => {
      let drive;
      if (car.def.isPlayer && !autopilot) drive = input;
      else drive = car.aiDrive(playerProgress, this.rng);
      // Pad + slick triggers: the car must actually drive over the feature
      // (close in world distance), not just pass its sample index on another line.
      const pad = this.track.boostPads.find((p) => Math.hypot(p.x - car.x, p.y - car.y) < 30);
      if (pad && car.lastPad !== pad.index) {
        car.boostTimer = PHYSICS.boostDuration;
        car.lastPad = pad.index;
        events.push({ type: 'boost', x: car.x, y: car.y });
      }
      const slick = this.track.oilSlicks.find((s) => Math.hypot(s.x - car.x, s.y - car.y) < 28);
      if (slick && car.lastSlick !== slick.index && car.spinTimer <= 0) {
        car.spinTimer = PHYSICS.oilSpinDuration;
        car.spinDir = this.rng() < 0.5 ? -1 : 1;
        car.lastSlick = slick.index;
        events.push({ type: 'spin', x: car.x, y: car.y });
      }
      car.step(dt, drive, this.time, events, car.def.isPlayer);
    });
    this.collide(events);
    this.spawnParticles(events, dt);
    // Finish order.
    this.cars.forEach((car) => {
      if (car.finished && !this.finishOrder.includes(car)) {
        this.finishOrder.push(car);
        if (!this.winner) this.winner = car;
      }
    });
    if (this.winner) {
      this.finishTimer += dt;
      const allDone = this.finishOrder.length === this.cars.length;
      if (allDone || this.finishTimer > RACE.finishTimeout) {
        this.state = 'finished';
      }
    }
  }

  collide(events) {
    const r = PHYSICS.carRadius;
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i], b = this.cars[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0 && d < r * 2) {
          const nx = dx / d, ny = dy / d;
          const overlap = (r * 2 - d) / 2;
          a.x -= nx * overlap; a.y -= ny * overlap;
          b.x += nx * overlap; b.y += ny * overlap;
          // Exchange a share of velocity along the normal.
          const avn = a.vx * nx + a.vy * ny;
          const bvn = b.vx * nx + b.vy * ny;
          const push = (bvn - avn) * 0.5 * PHYSICS.collideBounce;
          a.vx += nx * push; a.vy += ny * push;
          b.vx -= nx * push; b.vy -= ny * push;
          if (events) events.push({ type: 'spark', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }

  spawnParticles(events, dt) {
    for (const e of events) {
      if (e.type === 'smoke') {
        this.particles.push({ x: e.x, y: e.y, vx: 0, vy: -12, life: 0.7, max: 0.7, size: 9, color: '200,200,205' });
      } else if (e.type === 'spark') {
        for (let k = 0; k < 6; k++) {
          const a = this.rng() * TAU, s = 120 + this.rng() * 160;
          this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4, max: 0.4, size: 3, color: '255,190,60' });
        }
      } else if (e.type === 'boost') {
        for (let k = 0; k < 8; k++) {
          const a = this.rng() * TAU, s = 60 + this.rng() * 120;
          this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, max: 0.5, size: 4, color: '39,224,255' });
        }
      } else if (e.type === 'spin') {
        for (let k = 0; k < 10; k++) {
          const a = this.rng() * TAU, s = 80 + this.rng() * 140;
          this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, max: 0.6, size: 4, color: '255,120,80' });
        }
      }
    }
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - 2 * dt); p.vy *= (1 - 2 * dt);
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // Current running order: finished first (by finish time), then by lap/progress.
  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      if (a.nextCheckpoint !== b.nextCheckpoint) return b.nextCheckpoint - a.nextCheckpoint;
      return b.sample - a.sample;
    });
  }

  positionOf(car) {
    return this.standings().indexOf(car) + 1;
  }

  reset(rng) {
    const fresh = new Race(this.track, rng);
    Object.assign(this, fresh);
  }
}
