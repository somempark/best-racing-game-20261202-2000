// Canvas rendering: sunset circuit, cars, particles, HUD, minimap and screens.
// Written fresh in this session for Ember Rush GP.
import { CANVAS, PALETTE, RACE, TRACK } from './config.js';

const TAU = Math.PI * 2;

export function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0; this.camY = 0;
    this.grassDots = null;
  }

  // Pre-rendered grass speckle, drawn once per frame as a pattern offset.
  ensureGrass(track) {
    if (this.grassDots) return;
    const dots = [];
    let seed = 12345;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 900; i++) {
      dots.push([rnd() * 1600, rnd() * 1000, 1 + rnd() * 2.2, rnd() < 0.5 ? PALETTE.grassA : PALETTE.grassB]);
    }
    this.grassDots = dots;
  }

  render(race, track, input) {
    const ctx = this.ctx;
    const player = race.player;
    // Camera: follow the player with a lookahead in the direction of travel.
    const look = 90;
    const tx = player.x + Math.cos(player.angle) * look - CANVAS.w / 2;
    const ty = player.y + Math.sin(player.angle) * look - CANVAS.h / 2;
    this.camX += (tx - this.camX) * 0.18;
    this.camY += (ty - this.camY) * 0.18;
    // Clamp the camera so it never shows outside the world.
    this.camX = Math.max(-80, Math.min(1600 - CANVAS.w + 80, this.camX));
    this.camY = Math.max(-80, Math.min(1000 - CANVAS.h + 80, this.camY));

    this.ensureGrass(track);
    ctx.save();
    // Sky/sunset backdrop outside the world bounds.
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS.h);
    grad.addColorStop(0, '#2b1d3a');
    grad.addColorStop(0.55, '#7a2f3d');
    grad.addColorStop(1, '#e8703a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));
    // Grass.
    ctx.fillStyle = '#2e6b2c';
    ctx.fillRect(this.camX - 90, this.camY - 90, CANVAS.w + 180, CANVAS.h + 180);
    for (const [x, y, r, c] of this.grassDots) {
      if (x < this.camX - 20 || x > this.camX + CANVAS.w + 20 || y < this.camY - 20 || y > this.camY + CANVAS.h + 20) continue;
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    this.drawTrack(ctx, track);
    this.drawParticles(ctx, race);
    // Cars, sorted so lower (southern) cars draw on top.
    const cars = [...race.cars].sort((a, b) => a.y - b.y);
    for (const car of cars) this.drawCar(ctx, car);
    ctx.restore();

    this.drawHud(ctx, race);
    if (race.state === 'title') this.drawTitle(ctx, race);
    else if (race.state === 'countdown') this.drawCountdown(ctx, race);
    else if (race.state === 'paused') this.drawPaused(ctx);
    else if (race.state === 'finished') this.drawResults(ctx, race);
  }

  drawTrack(ctx, track) {
    const hw = TRACK.halfWidth;
    // Asphalt: stroke the centreline wide.
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    track.points.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = hw * 2;
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.points.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath();
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232,228,216,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    track.points.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Start / finish line: checkered band across the track at sample 0.
    const p0 = track.points[0];
    const n0 = track.normals[0];
    const t0 = track.tangents[0];
    ctx.save();
    ctx.translate(p0[0], p0[1]);
    ctx.rotate(Math.atan2(t0[1], t0[0]));
    for (let row = -2; row < 2; row++) {
      for (let col = -3; col < 3; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f2ea' : '#191919';
        ctx.fillRect(col * 10, row * 10 + (row < 0 ? -20 : 0) + (row >= 0 ? 0 : 0), 10, 10);
      }
    }
    // Kerb stripes beside the start line.
    for (let k = -4; k < 4; k++) {
      ctx.fillStyle = k % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.fillRect(-34, -hw - 12 + k * 6, 68, 6);
    }
    ctx.restore();
    // Boost pads: cyan chevrons across the track.
    for (const pad of track.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = PALETTE.boost;
      ctx.globalAlpha = 0.9;
      for (let c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.moveTo(c * 26 - 12, -26); ctx.lineTo(c * 26 + 4, 0); ctx.lineTo(c * 26 - 12, 26);
        ctx.lineTo(c * 26 - 2, 26); ctx.lineTo(c * 26 + 14, 0); ctx.lineTo(c * 26 - 2, -26);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    // Oil slicks: dark glossy blobs.
    for (const s of track.oilSlicks) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = PALETTE.oil;
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 15, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(120,90,200,0.5)';
      ctx.beginPath(); ctx.ellipse(-6, -3, 10, 5, 0.3, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.roundRect(-19, -11 + 3, 38, 23, 7); ctx.fill();
    // Body.
    ctx.fillStyle = car.def.color;
    ctx.beginPath(); ctx.roundRect(-19, -11, 38, 23, 7); ctx.fill();
    ctx.fillStyle = car.def.dark;
    ctx.beginPath(); ctx.roundRect(2, -9, 12, 18, 4); ctx.fill(); // cabin
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.roundRect(6, -7, 6, 14, 2); ctx.fill(); // windshield
    // Wheels.
    ctx.fillStyle = '#16161c';
    ctx.fillRect(-13, -13, 9, 4); ctx.fillRect(-13, 10, 9, 4);
    ctx.fillRect(7, -13, 9, 4); ctx.fillRect(7, 10, 9, 4);
    // Number + name.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(car.def.number), -6, 0);
    ctx.restore();
    // Name tag above the car.
    ctx.fillStyle = car.def.isPlayer ? '#ffb02e' : 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(car.def.name, car.x, car.y - 26);
    // Spin indicator.
    if (car.spinTimer > 0) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('SPIN!', car.x, car.y - 40);
    }
  }

  drawParticles(ctx, race) {
    for (const p of race.particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.fillStyle = `rgba(${p.color},${(a * 0.8).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, TAU); ctx.fill();
    }
  }

  drawHud(ctx, race) {
    const player = race.player;
    const pos = race.positionOf(player);
    const laps = Math.min(player.lap, RACE.laps);
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap + position.
    this.panel(ctx, 16, 14, 218, 74);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${laps}/${RACE.laps}`, 30, 44);
    ctx.fillStyle = pos === 1 ? PALETTE.accent : PALETTE.hudText;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(ordinal(pos), 30, 74);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('of 4 racers', 96, 74);
    // Top-centre: race time + best lap.
    this.panel(ctx, CANVAS.w / 2 - 120, 14, 240, 74);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fmtTime(race.time), CANVAS.w / 2, 44);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`Best lap ${fmtTime(player.bestLap)}`, CANVAS.w / 2, 72);
    // Wrong way warning.
    if (player.wrongWay && race.state === 'racing') {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY!', CANVAS.w / 2, 130);
    }
    // Bottom-right: speed + boost meter.
    this.panel(ctx, CANVAS.w - 236, CANVAS.h - 88, 220, 74);
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${kmh} km/h`, CANVAS.w - 30, CANVAS.h - 52);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('SHIFT boost', CANVAS.w - 30, CANVAS.h - 30);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(CANVAS.w - 220, CANVAS.h - 24, 190, 8);
    ctx.fillStyle = '#27e0ff';
    ctx.fillRect(CANVAS.w - 220, CANVAS.h - 24, 190 * (player.boostMeter / 100), 8);
    // Position tower (right side).
    const order = race.standings();
    this.panel(ctx, CANVAS.w - 236, 100, 220, 30 + order.length * 30);
    ctx.textAlign = 'left';
    order.forEach((car, i) => {
      const y = 128 + i * 30;
      ctx.fillStyle = car.def.isPlayer ? PALETTE.accent : PALETTE.hudText;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`${i + 1}. ${car.def.name}`, CANVAS.w - 222, y);
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? fmtTime(car.finishTime) : `Lap ${Math.min(car.lap, RACE.laps)}`, CANVAS.w - 30, y);
      ctx.textAlign = 'left';
    });
    this.drawMinimap(ctx, race);
    // Controls hint during the race.
    if (race.state === 'racing') {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Arrows / WASD drive · Space drift · Shift boost · P pause', 18, CANVAS.h - 16);
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  }

  drawMinimap(ctx, race) {
    const track = race.track;
    const mw = 200, mh = 126, mx = CANVAS.w - 236, my = CANVAS.h - 230;
    this.panel(ctx, mx, my, mw + 16, mh + 16);
    const sx = (mw - 8) / 1600, sy = (mh - 8) / 1000;
    const s = Math.min(sx, sy);
    const ox = mx + 8 + (mw - 8 - 1600 * s) / 2;
    const oy = my + 8 + (mh - 8 - 1000 * s) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    track.points.forEach(([x, y], i) => {
      const px = ox + x * s, py = oy + y * s;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.def.color;
      ctx.beginPath(); ctx.arc(ox + car.x * s, oy + car.y * s, car.def.isPlayer ? 6 : 4.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ox + car.x * s, oy + car.y * s, car.def.isPlayer ? 6 : 4.5, 0, TAU); ctx.stroke();
    }
  }

  drawTitle(ctx, race) {
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('EMBER RUSH GP', CANVAS.w / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Sunset circuit · 3 laps · 4 racers · boost pads · oil slicks', CANVAS.w / 2, 296);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD to drive · Space to drift · Shift to boost · P to pause', CANVAS.w / 2, 340);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) ctx.fillText('Press ENTER to race', CANVAS.w / 2, 420);
    const best = Number(localStorage.getItem('ember-rush-best') || 0);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Your best race: ${fmtTime(best)}`, CANVAS.w / 2, 462);
    }
  }

  drawCountdown(ctx, race) {
    ctx.textAlign = 'center';
    ctx.fillStyle = race.countdownShown === 'GO!' ? '#37e08a' : '#ffffff';
    ctx.font = 'bold 110px system-ui, sans-serif';
    ctx.fillText(race.countdownShown, CANVAS.w / 2, CANVAS.h / 2);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(10,8,20,0.6)';
    ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', CANVAS.w / 2, CANVAS.h / 2 - 10);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('Press P to resume', CANVAS.w / 2, CANVAS.h / 2 + 30);
  }

  drawResults(ctx, race) {
    ctx.fillStyle = 'rgba(10,8,20,0.68)';
    ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
    ctx.textAlign = 'center';
    const order = race.standings();
    const playerPos = race.positionOf(race.player);
    ctx.fillStyle = playerPos === 1 ? PALETTE.accent : '#ffffff';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `YOU FINISH ${ordinal(playerPos).toUpperCase()}`, CANVAS.w / 2, 170);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Race time ${fmtTime(race.player.finishTime ?? race.time)}  ·  Best lap ${fmtTime(race.player.bestLap)}`, CANVAS.w / 2, 210);
    // Results table.
    const x0 = CANVAS.w / 2 - 260, w = 520;
    this.panel(ctx, x0, 240, w, 40 + order.length * 40);
    ctx.textAlign = 'left';
    order.forEach((car, i) => {
      const y = 268 + i * 40;
      ctx.fillStyle = car.def.isPlayer ? PALETTE.accent : '#ffffff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`${i + 1}. ${car.def.name}  #${car.def.number}`, x0 + 20, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(fmtTime(car.finishTime), x0 + w - 20, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Press ENTER to race again', CANVAS.w / 2, 240 + 40 + order.length * 40 + 40);
  }
}
