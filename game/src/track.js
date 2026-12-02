// The circuit: a closed Catmull-Rom spline through the control points, cut into
// evenly spaced samples. Everything about position on track — progress, distance
// from the centreline, corner sharpness — is answered from the samples.

import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function createTrack() {
  const n = TRACK_POINTS.length;
  const raw = [];
  const perSeg = Math.ceil(TRACK_SAMPLES / n);
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let j = 0; j < perSeg; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / perSeg));
  }
  // Resample to exactly TRACK_SAMPLES evenly spaced points.
  const pts = [];
  let total = 0;
  const segLen = [];
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLen.push(len);
    total += len;
  }
  const stepLen = total / TRACK_SAMPLES;
  let acc = 0;
  let seg = 0;
  let segStart = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const target = i * stepLen;
    while (acc + segLen[seg] < target) {
      acc += segLen[seg];
      seg = (seg + 1) % raw.length;
      segStart = acc;
    }
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const f = segLen[seg] === 0 ? 0 : (target - segStart) / segLen[seg];
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // Heading of each sample, and how sharply the road turns there (radians per sample).
  const heading = [];
  const curve = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % TRACK_SAMPLES];
    heading.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    let d = heading[(i + 4) % TRACK_SAMPLES] - heading[(i - 4 + TRACK_SAMPLES) % TRACK_SAMPLES];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve.push(Math.abs(d));
  }
  const length = total;

  function at(index) {
    return pts[((index % TRACK_SAMPLES) + TRACK_SAMPLES) % TRACK_SAMPLES];
  }

  /** Index of the sample nearest (x, y), searching around `hint` first (fast when cars move little per step). */
  function nearest(x, y, hint) {
    let best = hint;
    let bestD = Infinity;
    const window = 24;
    for (let k = -window; k <= window; k += 1) {
      const i = ((hint + k) % TRACK_SAMPLES + TRACK_SAMPLES) % TRACK_SAMPLES;
      const p = pts[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the hint was stale (a respawn, a big jump), fall back to a full scan.
    if (bestD > TRACK_HALF_WIDTH * TRACK_HALF_WIDTH * 4) {
      for (let i = 0; i < TRACK_SAMPLES; i += 1) {
        const p = pts[i];
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  /** Sharpest bend within `ahead` samples of `index` (0 = straight, larger = tighter). */
  function maxCurveAhead(index, ahead) {
    let m = 0;
    for (let k = 0; k < ahead; k += 1) {
      const c = curve[(index + k) % TRACK_SAMPLES];
      if (c > m) m = c;
    }
    return m;
  }

  return { pts, heading, curve, length, at, nearest, maxCurveAhead, samples: TRACK_SAMPLES, halfWidth: TRACK_HALF_WIDTH };
}
