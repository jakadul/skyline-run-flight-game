// Boot and the single frame loop. Reads input, advances the aircraft in fixed
// steps, moves the chase camera, spins the propeller, paints the HUD, and handles
// the game flow: title, flight, crash/land/out-of-fuel end, restart.
//
// ?shot=cover|gate|town (with &seed=N) stages a real physics pose for the
// screenshots instead of starting a fresh sortie, paints two frames and sets
// window.__shotReady = true so an automated capture knows the frame is stable.
import * as THREE from './vendor/three.min.js';
import { PLANE, HUD, PHASE, RINGS, RUNWAY } from './config.js';
import { buildWorld, heightAt } from './world.js';
import { buildPlane } from './plane.js';
import { createAircraft, stepFlight, checkRings, forwardVector } from './flight.js';
import { createChaseCamera, updateChase } from './camera.js';
import { buildLighting } from './render.js';
import { createInput } from './input.js';
import { drawHud } from './hud.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const t = document.getElementById('title');
  if (t) t.style.display = 'none';
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);

const world = buildWorld();
const { group: planeGroup, propeller } = buildPlane();
world.scene.add(planeGroup);
const lights = buildLighting(world.scene);

const cam = createChaseCamera(window.innerWidth / window.innerHeight);
const hudCtx = hudCanvas.getContext('2d');

function sizeHud() {
  const dpr = Math.min(window.devicePixelRatio, 1.5);
  hudCanvas.width = window.innerWidth * dpr;
  hudCanvas.height = window.innerHeight * dpr;
  hudCanvas.style.width = `${window.innerWidth}px`;
  hudCanvas.style.height = `${window.innerHeight}px`;
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeHud();

const input = createInput(canvas);

let aircraft;
let started = false;
let ended = false;

/** Place the plane mesh from the aircraft state. */
function syncPlane(state) {
  planeGroup.position.copy(state.position);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(state.pitch, state.yaw, state.roll, 'YXZ');
  q.setFromEuler(e);
  // The mesh points -z by construction; the state's yaw 0 points +z, so flip.
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
  planeGroup.quaternion.copy(q);
  propeller.rotation.z = state.spin ?? 0;
}

/** Fly-through ring feedback: hide a hit ring and glow it. */
function refreshRings(state) {
  world.ringGroup.children.forEach((ring, i) => {
    ring.visible = i >= state.ringIndex;
  });
}

/** One simulation + render frame. */
function frame(dt) {
  if (started && !ended) {
    input.setDt(dt);
    const controls = input.read();
    // Fixed sub-steps for stable physics.
    const sub = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 60))));
    const h = dt / sub;
    for (let i = 0; i < sub; i += 1) {
      stepFlight(aircraft, controls, h, heightAt);
      const hit = checkRings(aircraft, world.rings);
      if (hit >= 0) refreshRings(aircraft);
    }
    if (aircraft.phase === PHASE.CRASHED || aircraft.phase === PHASE.LANDED || aircraft.phase === PHASE.OUT_OF_FUEL) {
      // Let the camera settle one beat before locking the end screen.
      if (aircraft.endTimer === undefined) aircraft.endTimer = 0;
      aircraft.endTimer += dt;
      if (aircraft.endTimer > 1.2) ended = true;
    }
    if (!ended) {
      syncPlane(aircraft);
      updateChase(cam, aircraft, dt);
    }
  } else if (!started) {
    // Title: slow orbit around the plane at rest on approach.
    const t = performance.now() * 0.00015;
    cam.camera.position.set(
      Math.cos(t) * 60 + aircraft.position.x,
      aircraft.position.y + 22,
      Math.sin(t) * 60 + aircraft.position.z,
    );
    cam.camera.lookAt(aircraft.position);
    syncPlane(aircraft);
  } else if (ended) {
    // End: hold the last camera, HUD shows the banner.
    updateChase(cam, aircraft, dt);
  }

  renderer.render(world.scene, cam.camera);
  drawHud(hudCtx, aircraft, cam, world.rings, window.innerWidth, window.innerHeight);

  if (shot && window.__shotReady === undefined) {
    window.__shotReady = true;
  }

  const msg = statusText();
  if (status.textContent !== msg) status.textContent = msg;
}

function statusText() {
  if (!aircraft) return '';
  const alt = Math.round(aircraft.altitude);
  const spd = Math.round(aircraft.speed);
  const hdg = Math.round(((aircraft.yaw * 180) / Math.PI + 360) % 360);
  return `Altitude ${alt} metres, speed ${spd} metres per second, heading ${hdg} degrees, gate ${aircraft.ringIndex} of ${RINGS.count}.`;
}

/** Start a sortie from the title. */
function startSortie() {
  if (started) return;
  started = true;
  window.addEventListener('keydown', () => {}, { once: true });
}

// Boot: staged shot or fresh sortie.
if (shot) {
  aircraft = stageShot(shot, heightAt, world.rings);
  refreshRings(aircraft);
  syncPlane(aircraft);
  if (shot === 'overhead') {
    // Debug: straight down on the runway so its geometry can be checked.
    cam.camera.position.set(RUNWAY.centre[0], 1400, RUNWAY.centre[1] + 1);
    cam.camera.up.set(0, 0, -1);
    cam.camera.lookAt(RUNWAY.centre[0], RUNWAY.altitude, RUNWAY.centre[1]);
  } else {
    updateChase(cam, aircraft, 1);
    for (let i = 0; i < 90; i += 1) updateChase(cam, aircraft, 1 / 60);
  }
  renderer.render(world.scene, cam.camera);
  drawHud(hudCtx, aircraft, cam, world.rings, window.innerWidth, window.innerHeight);
  window.__shotReady = true;
} else {
  aircraft = createAircraft();
  refreshRings(aircraft);
  syncPlane(aircraft);
  window.addEventListener('keydown', (e) => {
    if (!started && (e.code === 'Space' || e.code === 'Enter')) startSortie();
  });
  canvas.addEventListener('click', startSortie);
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam.camera.aspect = window.innerWidth / window.innerHeight;
  cam.camera.updateProjectionMatrix();
  sizeHud();
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frame(dt);
  requestAnimationFrame(loop);
}
// A staged screenshot keeps the posed frame: painting again from the live loop would
// orbit the camera away from it, so the loop is not started in shot mode.
if (!shot) requestAnimationFrame(loop);
