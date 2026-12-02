// Ember Rush GP — game configuration (written fresh in this session).
// A top-down sunset circuit racer: 3 laps, 4 cars, boost pads, oil slicks, drift.

export const WORLD = { w: 1600, h: 1000 };

// Closed circuit control points (clockwise). The spline is sampled from these.
export const TRACK_POINTS = [
  [320, 280], [620, 190], [980, 200], [1280, 280],
  [1400, 480], [1330, 720], [1080, 830], [760, 800],
  [520, 860], [260, 780], [190, 540], [230, 360],
];

export const TRACK = {
  samplesPerSegment: 64, // 12 segments -> 768 samples around the loop
  halfWidth: 58,         // drivable half-width in world units
  kerbWidth: 10,
  checkpoints: 8,        // sectors a car must pass in order for a lap to count
  boostPads: [0.18, 0.45, 0.72], // fractions around the loop
  oilSlicks: [0.30, 0.58, 0.88], // fractions around the loop
};

export const RACE = {
  laps: 3,
  countdownStep: 0.8, // seconds per 3-2-1-GO beat
  finishTimeout: 45,  // seconds after the winner finishes before the race auto-ends
};

export const PHYSICS = {
  maxSpeed: 540,        // player top speed, world units / second
  accel: 430,           // forward acceleration
  brake: 720,           // braking deceleration
  reverseMax: 170,      // top reverse speed
  turnRate: 3.1,        // rad / second at full steer and speed
  grip: 9.0,            // lateral velocity decay / second (normal)
  driftGrip: 3.2,       // lateral decay while drifting (Space held or hard steer)
  offTrackDrag: 260,    // extra decel / second when on the grass
  offTrackMax: 300,     // speed cap on the grass
  boostMultiplier: 1.55,
  boostDuration: 1.1,   // seconds of boost from a pad
  boostMeterMax: 100,   // Shift boost uses the meter
  boostMeterDrain: 55,  // meter per second while Shift-boosting
  boostMeterRegen: 9,   // meter per second when not boosting
  oilSpinDuration: 0.7, // seconds of lost steering on an oil slick
  carRadius: 17,        // collision circle radius
  collideBounce: 0.55,  // velocity kept after a car-car hit
};

// The four racers. The player is index 0.
export const RACERS = [
  { name: 'YOU',  number: 7,  color: '#ff7a1a', dark: '#c85a08', isPlayer: true,  skill: 1.0,  maxSpeed: 540 },
  { name: 'NOVA', number: 12, color: '#2f7bff', dark: '#1c55c4', isPlayer: false, skill: 0.985, maxSpeed: 532 },
  { name: 'VEX',  number: 33, color: '#ff3b30', dark: '#c41f18', isPlayer: false, skill: 0.97,  maxSpeed: 524 },
  { name: 'PIXI', number: 88, color: '#a259ff', dark: '#7a34d6', isPlayer: false, skill: 0.955, maxSpeed: 516 },
];

export const CANVAS = { w: 1280, h: 720 };

// Sunset palette for the scene.
export const PALETTE = {
  grassA: '#3f7a3a',
  grassB: '#356b31',
  asphalt: '#3a3a42',
  asphaltEdge: '#565660',
  kerbRed: '#d8443c',
  kerbWhite: '#f2ede2',
  line: '#e8e4d8',
  boost: '#27e0ff',
  oil: '#14101c',
  hudBg: 'rgba(12, 14, 24, 0.72)',
  hudText: '#ffffff',
  hudDim: '#b9c0d4',
  accent: '#ffb02e',
};
