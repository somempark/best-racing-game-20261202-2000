// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same
// racing-line autopilot the rivals use, so the frame is what a short race really
// looks like and the same seed always gives the same frame.
import { LAPS, STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 420;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Drive the player's car like a rival: chase a point ahead, brake for corners. */
function autopilot(world, car) {
  const track = world.track;
  const look = 26 + Math.abs(car.speed) * 0.06;
  const target = Math.floor(car.sample + look) % track.samples;
  const p = track.at(target);
  const h = track.heading[target];
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  const tx = p[0] + nx * car.lateral;
  const ty = p[1] + ny * car.lateral;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, wrapAngle(want - car.angle) * 2.2));
  const curve = track.maxCurveAhead(car.sample, 55);
  const wantSpeed = curve < 0.02 ? 640 : curve < 0.05 ? 470 : curve < 0.09 ? 360 : 270;
  const throttle = car.speed < wantSpeed ? 1 : (car.speed > wantSpeed + 60 ? -0.6 : 0.25);
  return { throttle, steer };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  // Skip the countdown: the scenes are mid-race frames, not the start lights.
  world.state.phase = 'race';
  world.state.time = 0;
  world.state.lapStart = 0;
  const player = world.state.cars[0];
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilot(world, player).throttle, autopilot(world, player).steer);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let finished = false;
  for (let i = 0; i < limit / STEP; i += 1) {
    const cmd = autopilot(world, player);
    world.step(STEP, cmd.throttle, cmd.steer);
    if (world.state.phase === 'over') { finished = true; break; }
  }
  if (name === 'end') {
    // The end frame is the results table: if the field has not finished yet,
    // let the clock run until it does (the loop above already covers it).
    return { screen: finished || world.state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

export { SCREEN_COUNTDOWN };
