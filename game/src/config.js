// Tunable constants for Skyline Run — one place for every number the flight model,
// the world generator and the missions share, so the feel of the plane can be
// changed without hunting through the code.

/// The far edge of the playable world, in metres. The terrain, the town and the
/// forests are all generated inside a square of this size, centred on the origin.
export const WORLD = {
  extent: 6000,          // metres from centre to edge
  waterLevel: 0.0,       // sea height on the y axis
  meshSegments: 180,     // terrain grid resolution (vertices per side)
  fogNear: 700,
  fogFar: 5200,
  sunDirection: [-0.45, 0.62, -0.62],
};

/// The aircraft: a light single-engine plane. Speeds in metres per second, rates
/// in radians per second, distances in metres. Tuned so throttle and turn
/// discipline matter: a hard bank bleeds energy and a dive overspeeds the airframe.
export const PLANE = {
  mass: 1100,
  thrustIdle: 3.0,        // m/s^2 at zero throttle
  thrustMax: 15.0,        // m/s^2 at full throttle
  dragBase: 0.0022,       // parasite drag coefficient (per (m/s)^2)
  inducedDrag: 0.0009,    // drag that grows with bank angle (energy bleed in turns)
  liftFactor: 0.042,      // how strongly banked lift turns the velocity vector
  gravity: 9.0,
  stallSpeed: 34.0,       // below this the wings stop holding the plane up
  maxSpeed: 165.0,        // beyond this a dive overspeeds and the airframe takes damage
  pitchRate: 0.95,        // rad/s, nose up/down
  rollRate: 2.1,          // rad/s, aileron roll
  yawRate: 0.42,          // rad/s, rudder
  maxPitch: 0.92,         // nose-up limit before the plane loops back
  maxRoll: 1.25,
  startAltitude: 320,
  maxFuel: 100,
  fuelBurnIdle: 0.9,      // % per second
  fuelBurnFull: 2.6,      // % per second at full throttle
  fuelBurnBoost: 5.0,     // % per second while boosting
  crashSpeed: 22.0,       // vertical speed below which a touchdown is a crash
};

/// Flight phases. CRUISE is free flight with a mission marker; APPROACH begins
/// when the runway is close and in front of the nose; LANDED ends the sortie well.
export const PHASE = {
  CRUISE: 'cruise',
  APPROACH: 'approach',
  LANDED: 'landed',
  CRASHED: 'crashed',
  OUT_OF_FUEL: 'out_of_fuel',
};

/// How the camera chases the plane: a lagged position behind and above the
/// aircraft, blended back to the cockpit view as speed rises.
export const CAMERA = {
  chaseDistance: 26,
  chaseHeight: 8.5,
  lag: 3.2,              // higher = the camera catches up faster
  fovBase: 62,
  fovSpeed: 14,          // extra fov degrees at max speed for a sense of pace
  lookAhead: 34,
};

/// The town: cluster of houses on a flattened shelf beside the final approach.
export const TOWN = { cx: 380, cz: -900, altitude: 40, spreadX: 360, spreadZ: 280 };

/// The runway: a strip carved flat into the island, with markings the HUD and the
/// landing check both reference.
export const RUNWAY = {
  length: 900,
  width: 46,
  heading: 0.0,          // radians, pointing along -z
  altitude: 22,          // metres above sea level the strip is carved to
  centre: [0, -1500],    // x,z in world metres
};

/// Ring gates the pilot flies through for score and fuel. Spawned by the world.
export const RINGS = {
  count: 7,
  radius: 34,
  scoreEach: 250,
  fuelEach: 12,
};

/// Weather and time of day drive the sky colour, the sun elevation and haze.
export const SKY = {
  topColor: 0x2a5d91,
  horizonColor: 0xcbd6dd,
  sunColor: 0xfff2d4,
  fogColor: 0xb9c6cf,
};

/// HUD layout, in CSS pixels of a 1280x720 canvas. Kept here so the render layer
/// and the screenshot script agree on where instruments sit.
export const HUD = {
  width: 1280,
  height: 720,
  panelAlpha: 0.72,
  accent: '#7fe3b0',
  warn: '#ff9d5c',
  danger: '#ff5d5d',
};
