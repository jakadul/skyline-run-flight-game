// The chase camera: sits behind and above the aircraft on a spring, looks a
// little ahead of the nose, and rolls gently with the wings so a hard bank reads
// without the horizon tipping out of frame. Never fights the pilot: the spring
// smooths but a snap-back returns it to the chase when the plane settles.
import * as THREE from './vendor/three.min.js';
import { CAMERA } from './config.js';
import { forwardVector } from './flight.js';

const desired = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const behind = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

export function createChaseCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(CAMERA.fovBase, aspect, 1.0, 14000);
  camera.position.set(0, 400, 2400);
  return {
    camera,
    position: camera.position.clone(),
    roll: 0,
  };
}

/** Update the chase camera to follow `state`. Returns nothing; the camera mutates. */
export function updateChase(cam, state, dt) {
  forwardVector(state, behind);
  // The camera trails behind the nose and above it, tilted by the roll a little.
  const rollOffset = Math.sin(state.roll) * 6;
  const heightOffset = CAMERA.chaseHeight + Math.sin(state.pitch) * -8;
  desired.copy(state.position)
    .addScaledVector(behind, -CAMERA.chaseDistance)
    .add(new THREE.Vector3(rollOffset, heightOffset, 0));

  // Spring toward the desired point, faster as the plane speeds up.
  const k = 1 - Math.exp(-CAMERA.lag * dt * (0.8 + state.speed / 180));
  cam.position.lerp(desired, k);

  // Ease the camera's roll toward a third of the plane's roll.
  cam.roll += (state.roll * 0.32 - cam.roll) * Math.min(1, dt * 4);
  cam.camera.position.copy(cam.position);

  // Look ahead of the plane so the runway/ring sits in frame.
  forwardVector(state, lookTarget);
  lookTarget.multiplyScalar(CAMERA.lookAhead).add(state.position);
  lookTarget.y += 2;
  cam.camera.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0);
  cam.camera.lookAt(lookTarget);

  // Widen the field of view with speed for pace.
  const targetFov = CAMERA.fovBase + (state.speed / 165) * CAMERA.fovSpeed;
  cam.camera.fov += (targetFov - cam.camera.fov) * Math.min(1, dt * 3);
  cam.camera.updateProjectionMatrix();
}
