// Flight dynamics: a simplified but honest fixed-wing model. Throttle sets the
// thrust, bank turns the velocity vector, drag bleeds energy, and a stall below
// the wing's speed drops the nose. Kept separate from rendering so the HUD reads
// the same numbers the physics writes.
import * as THREE from './vendor/three.min.js';
import { PLANE, PHASE, RUNWAY, WORLD, RINGS } from './config.js';

const forward = new THREE.Vector3();
const tmp = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

/** Create the aircraft state at the start of a sortie: airborne on the downwind leg. */
export function createAircraft() {
  return {
    position: new THREE.Vector3(
      RUNWAY.centre[0] - 260,
      PLANE.startAltitude,
      RUNWAY.centre[1] + 2200,
    ),
    // Euler angles: yaw around up, pitch around the right axis, roll around forward.
    yaw: Math.PI,        // pointing toward -z (the runway)
    pitch: -0.02,
    roll: 0.0,
    speed: 95,
    throttle: 0.7,
    boost: false,
    fuel: PLANE.maxFuel,
    phase: PHASE.CRUISE,
    altitude: PLANE.startAltitude,
    verticalSpeed: 0,
    damage: 0,
    score: 0,
    ringsHit: 0,
    ringIndex: 0,
    elapsed: 0,
    quaternion: new THREE.Quaternion(),
    landed: false,
    crashReason: null,
  };
}

/** The aircraft's forward direction from its yaw and pitch. */
export function forwardVector(state, target = new THREE.Vector3()) {
  const cp = Math.cos(state.pitch);
  return target.set(
    Math.sin(state.yaw) * cp,
    Math.sin(state.pitch),
    Math.cos(state.yaw) * cp,
  ).normalize();
}

/**
 * Advance the aircraft by dt seconds. `controls` is {pitch, roll, yaw, throttle,
 * boost} where pitch/roll/yaw are -1..1 and throttle is 0..1.
 */
export function stepFlight(state, controls, dt, heightAt) {
  if (state.phase === PHASE.CRASHED || state.phase === PHASE.LANDED || state.phase === PHASE.OUT_OF_FUEL) return;

  state.elapsed += dt;

  // Throttle and boost. Boost adds thrust but burns fuel fast.
  state.throttle = THREE.MathUtils.clamp(controls.throttle ?? state.throttle, 0, 1);
  state.boost = !!controls.boost && state.fuel > 3;

  // Pitch: limited by maxPitch, aided by throttle a little (nose authority).
  state.pitch += controls.pitch * PLANE.pitchRate * dt * (0.6 + 0.4 * state.throttle);
  state.pitch = THREE.MathUtils.clamp(state.pitch, -PLANE.maxPitch, PLANE.maxPitch);
  // In a steep climb the nose settles back to keep the loop closed.
  if (state.pitch > PLANE.maxPitch * 0.85) state.pitch -= 0.15 * dt;

  // Roll and yaw.
  state.roll += controls.roll * PLANE.rollRate * dt;
  state.roll = THREE.MathUtils.clamp(state.roll, -PLANE.maxRoll, PLANE.maxRoll);
  // Self-levelling: at zero roll input, wings return toward level.
  state.roll *= 1 - (0.55 * dt) * (controls.roll === 0 ? 1 : 0.1);
  state.yaw += controls.yaw * PLANE.yawRate * dt;

  // Thrust along the nose.
  const thrust = (state.boost ? PLANE.thrustMax * 1.45 : PLANE.thrustMax) *
    THREE.MathUtils.lerp(0.15, 1, state.throttle);
  state.speed += thrust * dt;

  // Drag: parasite drag plus induced drag from bank (a hard turn bleeds energy).
  const bank = Math.abs(state.roll);
  const drag = PLANE.dragBase * state.speed * state.speed +
    PLANE.inducedDrag * bank * state.speed * bank * state.speed;
  state.speed -= drag * dt;
  // Climbing bleeds speed, diving gains it, via gravity projected on the flight path.
  state.speed -= Math.sin(state.pitch) * PLANE.gravity * 1.6 * dt;
  state.speed = THREE.MathUtils.clamp(state.speed, 0, PLANE.maxSpeed * 1.15);

  // The turn: bank produces a horizontal turn at a rate set by lift and speed.
  const lift = state.speed > PLANE.stallSpeed;
  if (lift) {
    const turnRate = PLANE.liftFactor * Math.sin(state.roll) * (state.speed / 60);
    state.yaw += turnRate * dt;
    // Banked lift pulls the nose down a touch at high bank.
    state.pitch -= Math.sin(Math.abs(state.roll)) * 0.08 * dt;
  } else {
    // Stall: the nose drops hard.
    state.pitch -= 0.9 * dt;
    state.phase = state.phase === PHASE.CRUISE ? PHASE.CRUISE : state.phase;
  }

  // Integrate position along the nose direction.
  forwardVector(state, forward);
  state.position.addScaledVector(forward, state.speed * dt);
  state.altitude = state.position.y - heightAt(state.position.x, state.position.z);
  state.verticalSpeed = forward.y * state.speed;

  // Fuel burn.
  const burn = state.boost
    ? PLANE.fuelBurnBoost
    : THREE.MathUtils.lerp(PLANE.fuelBurnIdle, PLANE.fuelBurnFull, state.throttle);
  state.fuel = Math.max(0, state.fuel - burn * dt);
  if (state.fuel <= 0) {
    state.phase = PHASE.OUT_OF_FUEL;
    // Engine out: glide only.
    state.throttle = 0;
    state.pitch -= 0.25 * dt;
  }

  // Spin the prop to match throttle (the renderer reads state.spin).
  state.spin = (state.spin ?? 0) + (12 + state.throttle * 60) * dt;

  // Keep the plane inside the world.
  const limit = WORLD.extent * 0.92;
  if (Math.abs(state.position.x) > limit || Math.abs(state.position.z) > limit) {
    state.phase = PHASE.CRASHED;
    state.crashReason = 'Left the flying area';
  }

  detectGround(state, heightAt);
}

/** Ground contact: a gentle touchdown on the runway lands, anything else crashes. */
function detectGround(state, heightAt) {
  const ground = heightAt(state.position.x, state.position.z);
  const agl = state.position.y - ground;
  const onRunway = Math.abs(state.position.x - RUNWAY.centre[0]) < RUNWAY.width / 2 + 6 &&
    Math.abs(state.position.z - RUNWAY.centre[1]) < RUNWAY.length / 2;

  if (agl <= 0) {
    if (onRunway && Math.abs(state.verticalSpeed) < 9 && state.speed < 92) {
      state.position.y = ground + 0.9;
      state.phase = PHASE.LANDED;
      state.landed = true;
      state.pitch = 0;
      state.roll = 0;
    } else {
      state.position.y = ground + 0.4;
      state.phase = PHASE.CRASHED;
      state.crashReason = onRunway ? 'Touched down too fast' : 'Hit the ground';
    }
  } else if (agl < 40 && state.verticalSpeed < -PLANE.crashSpeed) {
    // A hard dive into rising ground reads as a crash even before contact.
    state.phase = PHASE.CRASHED;
    state.crashReason = 'Struck the terrain';
  }
}

/** Fly-through check against the ring gates; returns the ring hit or -1. */
export function checkRings(state, rings) {
  for (let i = state.ringIndex; i < rings.length; i += 1) {
    const r = rings[i];
    const d = state.position.distanceTo(r);
    if (d < RINGS.radius * 1.1) {
      state.ringIndex = i + 1;
      state.ringsHit += 1;
      state.score += RINGS.scoreEach;
      state.fuel = Math.min(PLANE.maxFuel, state.fuel + RINGS.fuelEach);
      return i;
    }
  }
  return -1;
}
