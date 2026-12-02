// Closed Catmull-Rom spline track: samples, tangents, normals, pads, slicks,
// nearest-sample lookup and lap checkpoint logic. Written fresh in this session.
import { TRACK_POINTS, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

export class Track {
  constructor() {
    const pts = TRACK_POINTS;
    const n = pts.length;
    const per = TRACK.samplesPerSegment;
    this.points = [];
    this.tangents = [];
    this.normals = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < per; s++) {
        this.points.push(catmullRom(p0, p1, p2, p3, s / per));
      }
    }
    this.count = this.points.length;
    // Tangent + normal per sample.
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      this.tangents.push([tx, ty]);
      this.normals.push([-ty, tx]);
    }
    // Cumulative length, for speed-independent progress.
    this.cum = [0];
    for (let i = 1; i <= this.count; i++) {
      const a = this.points[i - 1];
      const b = this.points[i % this.count];
      this.cum.push(this.cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this.cum[this.count];
    // Boost pads + oil slicks as { index, x, y, angle }.
    this.boostPads = TRACK.boostPads.map((f) => this.featureAt(f));
    this.oilSlicks = TRACK.oilSlicks.map((f) => this.featureAt(f));
    // Checkpoint sample indices (sectors a car must pass in order).
    this.checkpoints = [];
    for (let c = 0; c < TRACK.checkpoints; c++) {
      this.checkpoints.push(Math.floor((c * this.count) / TRACK.checkpoints));
    }
  }

  featureAt(frac) {
    const idx = Math.floor(frac * this.count) % this.count;
    const p = this.points[idx];
    const t = this.tangents[idx];
    return { index: idx, x: p[0], y: p[1], angle: Math.atan2(t[1], t[0]) };
  }

  // Nearest sample index to (x, y), searching locally around `hint` first.
  nearest(x, y, hint = 0) {
    const N = this.count;
    let best = hint, bestD = Infinity;
    const span = 40;
    for (let k = -span; k <= span; k++) {
      const i = (((hint + k) % N) + N) % N;
      const p = this.points[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the local window is far off (teleport / first frame), fall back to a full scan.
    if (bestD > 120 * 120) {
      for (let i = 0; i < N; i++) {
        const p = this.points[i];
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Point + tangent a number of samples ahead of `index` (wraps around).
  ahead(index, steps) {
    const i = (((index + steps) % this.count) + this.count) % this.count;
    return { x: this.points[i][0], y: this.points[i][1], tx: this.tangents[i][0], ty: this.tangents[i][1], index: i };
  }

  // Signed distance of a sample index from the start line, in samples.
  progressOf(index) {
    return index;
  }
}
