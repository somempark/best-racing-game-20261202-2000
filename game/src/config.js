// Every tuning number, colour and the track shape in one place.
// The world is a 2600x1700 sunset circuit; the renderer shows a camera-sized
// window of it, so no rule below depends on the screen size.

export const WORLD = { width: 2600, height: 1700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** The circuit's centreline, as control points a closed Catmull-Rom spline runs through. */
export const TRACK_POINTS = [
  [400, 1300], [700, 1520], [1300, 1540], [1900, 1460],
  [2250, 1200], [2280, 800], [2050, 500], [1600, 380],
  [1100, 430], [700, 350], [380, 600], [330, 950],
];

/** Half the road's width, in world pixels. */
export const TRACK_HALF_WIDTH = 100;

/** How many samples the spline is cut into (lap progress is measured in samples). */
export const TRACK_SAMPLES = 800;

export const CAR = {
  width: 46,
  length: 78,
  accel: 560,
  brake: 980,
  reverseMax: 140,
  maxSpeed: 640,
  offTrackMax: 250,
  turnRate: 2.7,
  grip: 6.0,
  driftGrip: 2.6,
};

/** The four racers: the player first, then three rivals. */
export const RACERS = [
  { name: 'YOU', color: '#ff7a1a', dark: '#c85a08', number: '7' },
  { name: 'NOVA', color: '#22d3ee', dark: '#0e7490', number: '12' },
  { name: 'VEX', color: '#c084fc', dark: '#7e22ce', number: '33' },
  { name: 'PIXI', color: '#a3e635', dark: '#4d7c0f', number: '88' },
];

/** Boost pads sit on straights; oil slicks sit just past corners. Sample indices. */
export const BOOST_PADS = [90, 330, 560];
export const OIL_SLICKS = [210, 470, 690];

export const PALETTE = {
  backdrop: '#1a1025',
  grassA: '#2f6b2f',
  grassB: '#2d682d',
  grassDark: '#265826',
  asphalt: '#3b3f4a',
  asphaltEdge: '#e8e4d8',
  line: '#f5f1e6',
  sand: '#c9a86a',
  sky: '#ff9a5c',
  panel: 'rgba(16, 12, 28, 0.88)',
  text: '#fdf6ec',
  muted: '#c9b8a3',
  gold: '#f2c94c',
  red: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-rush-gp.best';
