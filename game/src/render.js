// Drawing only: the world's state and the current screen in, pixels out. A camera
// follows the player's car over the circuit; the HUD shows lap, position, time,
// best lap and speed, plus a live minimap. Flat shapes and canvas text, no images.

import { BOOST_PADS, CAR, FONT, LAPS, OIL_SLICKS, PALETTE, TRACK_HALF_WIDTH, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW_W = 1280;
const VIEW_H = 720;

function formatTime(t) {
  if (!t || t <= 0) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, camX: 0, camY: 0 };
  let grassPattern = null;

  function makeGrass() {
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 256;
    const g = tile.getContext('2d');
    g.fillStyle = PALETTE.grassA;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = PALETTE.grassB;
    for (let i = 0; i < 8; i += 1) g.fillRect(0, i * 32, 256, 16);
    g.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 40; i += 1) {
      g.fillRect(Math.floor((i * 97) % 256), Math.floor((i * 61) % 256), 3, 3);
    }
    grassPattern = context.createPattern(tile, 'repeat');
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW_W, height / VIEW_H);
    view.x = (width - VIEW_W * view.scale) / 2;
    view.y = (height - VIEW_H * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `700 ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function traceTrack(track) {
    context.beginPath();
    context.moveTo(track.pts[0][0], track.pts[0][1]);
    for (let i = 1; i < track.pts.length; i += 1) context.lineTo(track.pts[i][0], track.pts[i][1]);
    context.closePath();
  }

  function drawTrack(state) {
    const track = state.track;
    // Grass.
    context.fillStyle = grassPattern || PALETTE.grassA;
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    // Sand run-off outside the far corners.
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.arc(2250, 1180, 150, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(2050, 520, 120, 0, Math.PI * 2);
    context.fill();
    // Asphalt: a pale edge, then the road, then the dashed centre line.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    traceTrack(track);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
    context.stroke();
    traceTrack(track);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF_WIDTH * 2;
    context.stroke();
    traceTrack(track);
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 4;
    context.setLineDash([34, 30]);
    context.stroke();
    context.setLineDash([]);
    // Start / finish line: a checkered band across the road at sample 0.
    const p = track.at(0);
    const h = track.heading[0];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const dx = Math.cos(h);
    const dy = Math.sin(h);
    const cell = 14;
    for (let row = -2; row < 2; row += 1) {
      for (let col = 0; col < 14; col += 1) {
        const across = -TRACK_HALF_WIDTH + col * cell;
        const along = row * cell;
        context.fillStyle = (row + col) % 2 === 0 ? '#f5f1e6' : '#14141c';
        context.fillRect(p[0] + nx * across + dx * along, p[1] + ny * across + dy * along, cell, cell);
      }
    }
    // Boost pads: glowing chevrons on the road.
    for (const pad of BOOST_PADS) {
      const q = track.at(pad);
      const hh = track.heading[pad];
      context.save();
      context.translate(q[0], q[1]);
      context.rotate(hh);
      context.fillStyle = 'rgba(34, 211, 238, 0.85)';
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(-18 + k * 22, -26);
        context.lineTo(2 + k * 22, 0);
        context.lineTo(-18 + k * 22, 26);
        context.lineTo(-6 + k * 22, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    // Oil slicks: dark glossy patches.
    for (const slick of OIL_SLICKS) {
      const q = track.at(slick);
      context.fillStyle = 'rgba(10, 10, 16, 0.75)';
      context.beginPath();
      context.ellipse(q[0], q[1], 34, 20, track.heading[slick], 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(120, 90, 200, 0.5)';
      context.beginPath();
      context.ellipse(q[0] - 6, q[1] - 4, 14, 7, track.heading[slick], 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    const w = CAR.width;
    const l = CAR.length;
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.roundRect(-l / 2 + 3, -w / 2 + 4, l, w, 10);
    context.fill();
    // Body.
    context.fillStyle = car.racer.color;
    context.beginPath();
    context.roundRect(-l / 2, -w / 2, l, w, 10);
    context.fill();
    // Nose stripe and spoiler.
    context.fillStyle = car.racer.dark;
    context.fillRect(l / 2 - 14, -w / 2 + 4, 8, w - 8);
    context.fillRect(-l / 2 - 4, -w / 2 - 2, 8, w + 4);
    // Cockpit and windshield.
    context.fillStyle = '#14141c';
    context.beginPath();
    context.roundRect(-6, -w / 2 + 8, 22, w - 16, 6);
    context.fill();
    context.fillStyle = 'rgba(180, 220, 255, 0.75)';
    context.beginPath();
    context.roundRect(14, -w / 2 + 9, 8, w - 18, 3);
    context.fill();
    // Number roundel on the roof.
    context.fillStyle = '#fdf6ec';
    context.beginPath();
    context.arc(-2, 0, 11, 0, Math.PI * 2);
    context.fill();
    text(car.racer.number, -2, 4, 13, '#14141c', 'center', 'middle');
    // Boost flame.
    if (car.boost > 0) {
      context.fillStyle = '#f97316';
      context.beginPath();
      context.moveTo(-l / 2 - 4, -10);
      context.lineTo(-l / 2 - 26, 0);
      context.lineTo(-l / 2 - 4, 10);
      context.closePath();
      context.fill();
      context.fillStyle = '#fde68a';
      context.beginPath();
      context.moveTo(-l / 2 - 4, -5);
      context.lineTo(-l / 2 - 16, 0);
      context.lineTo(-l / 2 - 4, 5);
      context.closePath();
      context.fill();
    }
    context.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const fade = 1 - p.life / p.max;
      if (p.kind === 0) context.fillStyle = `rgba(200, 200, 200, ${0.45 * fade})`;
      else if (p.kind === 1) context.fillStyle = `rgba(249, 115, 22, ${0.8 * fade})`;
      else context.fillStyle = `rgba(253, 230, 138, ${0.9 * fade})`;
      context.beginPath();
      context.arc(p.x, p.y, p.size * (p.kind === 0 ? (1 + p.life) : 1), 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawMinimap(state, order) {
    const track = state.track;
    const mw = 220;
    const mh = 142;
    const mx = 24;
    const my = VIEW_H - mh - 20;
    const scale = Math.min(mw / WORLD.width, mh / WORLD.height);
    const ox = mx + (mw - WORLD.width * scale) / 2;
    const oy = my + (mh - WORLD.height * scale) / 2;
    context.fillStyle = 'rgba(16, 12, 28, 0.72)';
    context.beginPath();
    context.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 10);
    context.fill();
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(ox + track.pts[0][0] * scale, oy + track.pts[0][1] * scale);
    for (let i = 1; i < track.pts.length; i += 1) context.lineTo(ox + track.pts[i][0] * scale, oy + track.pts[i][1] * scale);
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.racer.color;
      context.beginPath();
      context.arc(ox + car.x * scale, oy + car.y * scale, car.index === 0 ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
      if (car.index === 0) {
        context.strokeStyle = '#fdf6ec';
        context.lineWidth = 2;
        context.stroke();
      }
    }
    void order;
  }

  function drawHud(state, order) {
    const player = state.cars[0];
    const pos = order.indexOf(0) + 1;
    // Top bar.
    context.fillStyle = 'rgba(16, 12, 28, 0.72)';
    context.beginPath();
    context.roundRect(16, 14, VIEW_W - 32, 64, 12);
    context.fill();
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 40, 40, 30, PALETTE.text, 'left', 'middle');
    text(`${ordinal(pos)} / ${state.cars.length}`, 40, 64, 18, PALETTE.gold, 'left', 'middle');
    text(formatTime(state.time), VIEW_W / 2, 40, 30, PALETTE.text, 'center', 'middle');
    text('RACE TIME', VIEW_W / 2, 64, 14, PALETTE.muted, 'center', 'middle');
    text(`BEST LAP ${formatTime(state.bestLap)}`, VIEW_W - 40, 40, 20, PALETTE.text, 'right', 'middle');
    text(player.finished ? `FINISHED ${formatTime(player.finishTime)}` : 'EMBER RUSH GP', VIEW_W - 40, 64, 14, player.finished ? PALETTE.gold : PALETTE.muted, 'right', 'middle');
    // Speed, bottom right.
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    context.fillStyle = 'rgba(16, 12, 28, 0.72)';
    context.beginPath();
    context.roundRect(VIEW_W - 196, VIEW_H - 96, 172, 76, 12);
    context.fill();
    text(`${kmh}`, VIEW_W - 76, VIEW_H - 52, 44, PALETTE.text, 'center', 'middle');
    text('km/h', VIEW_W - 76, VIEW_H - 26, 15, PALETTE.muted, 'center', 'middle');
    if (player.boost > 0) text('BOOST!', VIEW_W - 196, VIEW_H - 108, 20, '#22d3ee', 'left', 'middle');
    if (player.oil > 0) text('OIL! SLIDING', VIEW_W - 196, VIEW_H - 108, 20, '#c084fc', 'left', 'middle');
    // Position tower, right edge.
    for (let i = 0; i < order.length; i += 1) {
      const car = state.cars[order[i]];
      const y = 110 + i * 34;
      context.fillStyle = car.index === 0 ? 'rgba(255, 122, 26, 0.9)' : 'rgba(16, 12, 28, 0.72)';
      context.beginPath();
      context.roundRect(VIEW_W - 148, y, 124, 28, 8);
      context.fill();
      text(`${i + 1}`, VIEW_W - 132, y + 14, 17, '#fdf6ec', 'left', 'middle');
      context.fillStyle = car.racer.color;
      context.beginPath();
      context.arc(VIEW_W - 104, y + 14, 7, 0, Math.PI * 2);
      context.fill();
      text(car.racer.name, VIEW_W - 88, y + 14, 15, '#fdf6ec', 'left', 'middle');
    }
    drawMinimap(state, order);
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const lineH = 34;
    const height = 150 + lines.length * lineH + 70;
    const x = (VIEW_W - width) / 2;
    const y = (VIEW_H - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, width, height, 16);
    context.fill();
    context.strokeStyle = 'rgba(255, 122, 26, 0.6)';
    context.lineWidth = 2;
    context.stroke();
    text(title, VIEW_W / 2, y + 72, 46, PALETTE.text, 'center', 'middle');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW_W / 2, y + 128 + i * lineH, 20, PALETTE.muted, 'center', 'middle');
    }
    text(prompt, VIEW_W / 2, y + height - 36, 22, PALETTE.gold, 'center', 'middle');
  }

  function drawCountdown(state) {
    const n = Math.ceil(state.countdown);
    if (n >= 1 && n <= 3) {
      text(String(n), VIEW_W / 2, VIEW_H / 2 - 40, 150, PALETTE.gold, 'center', 'middle');
    } else {
      text('GO!', VIEW_W / 2, VIEW_H / 2 - 40, 150, '#a3e635', 'center', 'middle');
    }
    text('Get ready…', VIEW_W / 2, VIEW_H / 2 + 60, 24, PALETTE.text, 'center', 'middle');
  }

  function drawResults(state) {
    const rows = [...state.results].sort((a, b) => a.time - b.time);
    const lines = rows.map((r, i) => {
      const car = state.cars[r.index];
      return `${ordinal(i + 1)}   ${car.racer.name}  #${car.racer.number}   ${formatTime(r.time)}`;
    });
    const title = state.results[0] && state.results[0].index === 0 ? 'YOU WIN!' : 'RACE OVER';
    drawPanel(title, lines.length ? lines : ['No finishers yet.'], 'Press Space to race again  ·  R to restart');
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, screen, order, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const player = state.cars[0];
    // Camera: follow the player, clamped to the world.
    const targetX = Math.max(VIEW_W / 2, Math.min(WORLD.width - VIEW_W / 2, player.x));
    const targetY = Math.max(VIEW_H / 2, Math.min(WORLD.height - VIEW_H / 2, player.y));
    view.camX += (targetX - view.camX) * 0.12;
    view.camY += (targetY - view.camY) * 0.12;
    if (screen === SCREEN_TITLE) {
      // Title: a slow pan across the whole circuit instead of chasing the car.
      const t = performance.now() / 1000;
      view.camX = WORLD.width / 2 + Math.cos(t * 0.08) * 500;
      view.camY = WORLD.height / 2 + Math.sin(t * 0.11) * 260;
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x - (view.camX - VIEW_W / 2) * view.scale, view.y - (view.camY - VIEW_H / 2) * view.scale);
    drawTrack(state);
    // Cars furthest back first so overlaps read correctly.
    const sorted = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of sorted) drawCar(car);
    drawParticles(state);
    // Back to screen space for the HUD and panels.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(16, 12, 28, 0.45)';
      context.fillRect(0, 0, VIEW_W, VIEW_H);
      text('EMBER RUSH GP', VIEW_W / 2, 168, 84, PALETTE.text, 'center', 'middle');
      text('A sunset sprint: 3 laps, 4 racers, one checkered flag.', VIEW_W / 2, 232, 26, PALETTE.gold, 'center', 'middle');
      text('Steer with ← → or A D · Accelerate ↑ / W · Brake ↓ / S', VIEW_W / 2, 300, 22, PALETTE.text, 'center', 'middle');
      text('Cyan chevrons boost you. Purple oil spins you. Stay on the road.', VIEW_W / 2, 336, 22, PALETTE.text, 'center', 'middle');
      if (best > 0) text(`Best race: ${formatTime(best)}`, VIEW_W / 2, 386, 22, PALETTE.muted, 'center', 'middle');
      text('Press Space or click to start', VIEW_W / 2, 470, 28, PALETTE.gold, 'center', 'middle');
      return;
    }
    drawHud(state, order);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The race waits for you.'], 'Press P to resume  ·  R to restart');
    else if (screen === SCREEN_OVER) drawResults(state);
  }

  makeGrass();
  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    formatTime,
    /** Point the camera at (x, y) at once, with no pan: for staged screenshots. */
    snap(x, y) {
      view.camX = Math.max(VIEW_W / 2, Math.min(WORLD.width - VIEW_W / 2, x));
      view.camY = Math.max(VIEW_H / 2, Math.min(WORLD.height - VIEW_H / 2, y));
    },
  };
}
