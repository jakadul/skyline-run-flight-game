// Builds the island the pilot flies over: a height field with hills, a carved
// runway basin, a coastline that falls into the sea, a town of blocky houses on a
// flat shelf, scattered forests and a ring of target gates. Every mesh is built
// here from plain three.js geometry so there are no external model files.
import * as THREE from './vendor/three.min.js';
import { WORLD, RUNWAY, RINGS, SKY, TOWN } from './config.js';
import { fbm, ridged, makeRandom } from './noise.js';

const SEED = 7821;

/** A small inland lake west of the runway, dug below sea level and filled. */
export const LAKE = { x: -900, z: -1500, radius: 560, level: 8 };

/** Height of the island at world (x, z), before any flattening for structures. */
function baseHeight(x, z) {
  const nx = x / WORLD.extent;
  const nz = z / WORLD.extent;
  // A radial falloff so the island ends in water rather than a cliff.
  const radial = Math.sqrt(nx * nx + nz * nz);
  const coast = THREE.MathUtils.smoothstep(radial, 0.62, 0.98);
  const rolling = fbm(x * 0.0016, z * 0.0016, SEED, 5) - 0.42;
  const hills = rolling * 260 * (1 - coast);
  const spine = ridged(x * 0.0009 + 4.1, z * 0.0009 - 2.3, SEED + 7, 3);
  const mountains = Math.max(0, spine - 0.55) * 520 * (1 - coast);
  const land = 60 + hills + mountains - coast * 120;
  return land;
}

/** Smooth runway shelf: lowers and flattens the ground around the strip, and grades
 * a long approach apron to the north so final approach is clear of hills. */
function runwayFlatten(x, z, h) {
  const dx = x - RUNWAY.centre[0];
  const dz = z - RUNWAY.centre[1];
  const along = Math.abs(dz) / (RUNWAY.length * 0.5);
  const across = Math.abs(dx) / (RUNWAY.width * 1.4 + 60);
  // Extend the flattened corridor into a broad apron to the north (negative dz side
  // is not used; the approach the shots fly in from is +z).
  const apron = dz > 0 ? RUNWAY.length * 0.5 + 1100 : RUNWAY.length * 0.5;
  const alongF = Math.abs(dz) / apron;
  const near = Math.max(alongF, across);
  if (near > 1.4) return h;
  const w = 1 - THREE.MathUtils.smoothstep(near, 0.35, 1.4);
  return THREE.MathUtils.lerp(h, RUNWAY.altitude, w);
}

/** Final terrain height at (x, z), including the runway shelf and the town shelf. */
export function heightAt(x, z) {
  let h = baseHeight(x, z);
  h = runwayFlatten(x, z, h);
  // A flat shelf for the town, beside the final approach.
  const tx = x - TOWN.cx;
  const tz = z - TOWN.cz;
  const town = Math.max(Math.abs(tx) / (TOWN.spreadX * 0.6), Math.abs(tz) / (TOWN.spreadZ * 0.6));
  if (town <= 1.4) {
    const w = 1 - THREE.MathUtils.smoothstep(town, 0.4, 1.4);
    h = THREE.MathUtils.lerp(h, TOWN.altitude, w);
  }
  // A lake basin: dig toward a shallow bed and blend back to the hills at the rim.
  const lx = x - LAKE.x;
  const lz = z - LAKE.z;
  const lakeD = Math.sqrt(lx * lx + lz * lz) / LAKE.radius;
  if (lakeD < 1.25) {
    const w = 1 - THREE.MathUtils.smoothstep(lakeD, 0.6, 1.25);
    h = THREE.MathUtils.lerp(h, LAKE.level - 8, w);
  }
  return h;
}

/** Vertex colour for a height and slope: sand near the water, grass, rock, snow. */
function landColor(h, slope, y) {
  const c = new THREE.Color();
  if (h < WORLD.waterLevel + 3) {
    c.setHex(0xc9bb8f);                       // beach sand
  } else if (y > 360) {
    c.setHex(0xeaf1f5);                       // snow caps
  } else if (slope > 0.55 || y > 250) {
    c.setHex(0x77706a);                       // bare rock on steep faces
  } else if (y < 45) {
    c.setHex(0x6b8f4e);                       // lowland grass
  } else {
    c.setHex(0x547b3f).lerp(new THREE.Color(0x7c9a5c), fbm(h * 3, y * 3, 11, 2));
  }
  return c;
}

/** Build the terrain mesh and a translucent sea plane. Returns {terrain, water}. */
export function buildTerrain() {
  const seg = WORLD.meshSegments;
  const size = WORLD.extent * 2;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    // Slope from finite differences, for colour banding.
    const hx = heightAt(x + 8, z) - h;
    const hz = heightAt(x, z + 8) - h;
    const slope = Math.min(1, Math.sqrt(hx * hx + hz * hz) / 8);
    color.copy(landColor(h, slope, h));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = false;

  const waterGeo = new THREE.PlaneGeometry(size * 1.4, size * 1.4, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhongMaterial({
    color: 0x2f6f95, transparent: true, opacity: 0.82,
    shininess: 90, specular: 0xbfe0ff,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = WORLD.waterLevel;

  // The inland lake: a disc of the same water colour at the lake's level.
  const lakeGeo = new THREE.CircleGeometry(LAKE.radius * 0.92, 48);
  lakeGeo.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(lakeGeo, waterMat.clone());
  lake.material.opacity = 0.9;
  lake.position.set(LAKE.x, LAKE.level, LAKE.z);

  return { terrain, water, lake };
}

/** A painted runway: dark tarmac with centre line, threshold bars and edge lights. */
export function buildRunway() {
  const group = new THREE.Group();
  const len = RUNWAY.length;
  const wid = RUNWAY.width;
  const [cx, cz] = RUNWAY.centre;
  const y = RUNWAY.altitude + 0.6;

  const tarmac = new THREE.Mesh(
    new THREE.BoxGeometry(wid, 1.2, len),
    new THREE.MeshLambertMaterial({ color: 0x3a3d42 }),
  );
  tarmac.position.set(cx, y, cz);
  group.add(tarmac);

  const markMat = new THREE.MeshBasicMaterial({ color: 0xf2f2ea });
  // Centre dashes.
  for (let t = -len / 2 + 60; t < len / 2 - 60; t += 48) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 22), markMat);
    dash.position.set(cx, y + 0.7, cz + t);
    group.add(dash);
  }
  // Threshold bars at both ends.
  for (const sign of [-1, 1]) {
    for (let k = -3; k <= 3; k += 1) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 34), markMat);
      bar.position.set(cx + k * 6.2, y + 0.7, cz + sign * (len / 2 - 34));
      group.add(bar);
    }
  }
  // Edge lights.
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  for (let t = -len / 2; t <= len / 2; t += 40) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 6, 6), lightMat);
      lamp.position.set(cx + side * (wid / 2 + 2), y + 1.2, cz + t);
      group.add(lamp);
    }
  }
  return group;
}

// A town of blocky houses and a few taller blocks on a shelf east of the runway.
export function buildTown() {
  const group = new THREE.Group();
  const rand = makeRandom(4242);
  const roofColors = [0xa8553e, 0x6d7c8c, 0x8a4b3a, 0x4a6274];
  const wallColors = [0xd9cdb6, 0xc7bb9f, 0xe3dccb, 0xb9ad95];
  const { cx, cz } = TOWN;
  for (let i = 0; i < 64; i += 1) {
    const ox = (rand() - 0.5) * TOWN.spreadX;
    const oz = (rand() - 0.5) * TOWN.spreadZ;
    const w = 12 + rand() * 16;
    const d = 12 + rand() * 16;
    const floors = 1 + Math.floor(rand() * 4);
    const h = floors * 7 + 6;
    const house = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: wallColors[i % wallColors.length] }),
    );
    const gy = heightAt(cx + ox, cz + oz);
    house.position.set(cx + ox, gy + h / 2, cz + oz);
    group.add(house);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 6, 4),
      new THREE.MeshLambertMaterial({ color: roofColors[i % roofColors.length] }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(cx + ox, gy + h + 3, cz + oz);
    group.add(roof);
  }
  return group;
}

/** Scattered conifer forests across the habitable slopes. */
export function buildForest(count = 900) {
  const rand = makeRandom(9091);
  const trunkGeo = new THREE.CylinderGeometry(0.8, 1.1, 8, 5);
  const coneGeo = new THREE.ConeGeometry(4.2, 16, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4632 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x375d33 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const leaves = new THREE.InstancedMesh(coneGeo, leafMat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 12) {
    guard += 1;
    const x = (rand() - 0.5) * WORLD.extent * 1.7;
    const z = (rand() - 0.5) * WORLD.extent * 1.7;
    const h = heightAt(x, z);
    if (h < 40 || h > 300) continue;
    // Keep the town and the runway clear.
    if (Math.abs(x - 900) < 480 && Math.abs(z + 1200) < 380) continue;
    if (Math.abs(x - RUNWAY.centre[0]) < 90 && Math.abs(z - RUNWAY.centre[1]) < RUNWAY.length * 0.6) continue;
    const sc = 0.7 + rand() * 0.9;
    s.set(sc, sc, sc);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI);
    p.set(x, h + 4 * sc, z);
    m.compose(p, q, s);
    trunks.setMatrixAt(placed, m);
    p.set(x, h + 12 * sc, z);
    m.compose(p, q, s);
    leaves.setMatrixAt(placed, m);
    placed += 1;
  }
  trunks.count = placed;
  leaves.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  const group = new THREE.Group();
  group.add(trunks, leaves);
  return group;
}

/** Seven target gates laid out as a course that climbs then descends toward the town. */
export function buildRings() {
  const rings = [];
  const group = new THREE.Group();
  const rand = makeRandom(3131);
  const torusGeo = new THREE.TorusGeometry(RINGS.radius, 2.4, 10, 32);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x63f2c2, transparent: true, opacity: 0.92 });
  let px = RUNWAY.centre[0];
  let pz = RUNWAY.centre[1] + 600;
  let py = 150;
  for (let i = 0; i < RINGS.count; i += 1) {
    pz += 620 + rand() * 120;
    px += (rand() - 0.5) * 520;
    py = 150 + Math.sin(i * 0.8) * 90 + rand() * 60;
    const ground = heightAt(px, pz);
    py = Math.max(py, ground + 90);
    const ring = new THREE.Mesh(torusGeo, glowMat.clone());
    ring.position.set(px, py, pz);
    ring.rotation.y = Math.PI / 2;
    group.add(ring);
    rings.push(new THREE.Vector3(px, py, pz));
  }
  return { group, rings, materials: group.children.map((c) => c.material) };
}

/** A few distant cloud puffs so the sky is not empty. */
export function buildClouds(count = 22) {
  const rand = makeRandom(717);
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: true });
  for (let i = 0; i < count; i += 1) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(60 + rand() * 90, 10, 8), mat);
    puff.position.set((rand() - 0.5) * 7000, 900 + rand() * 500, (rand() - 0.5) * 7000);
    puff.scale.set(2.2 + rand() * 1.5, 0.7, 1.6 + rand());
    group.add(puff);
  }
  return group;
}

/** Everything static: terrain, sea, runway, town, forest, clouds and the gates. */
export function buildWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY.horizonColor);
  scene.fog = new THREE.Fog(SKY.fogColor, WORLD.fogNear, WORLD.fogFar);

  const { terrain, water, lake } = buildTerrain();
  scene.add(terrain, water, lake);
  const runway = buildRunway();
  scene.add(runway);
  const town = buildTown();
  scene.add(town);
  const forest = buildForest();
  scene.add(forest);
  const clouds = buildClouds();
  scene.add(clouds);
  const { group: ringGroup, rings, materials } = buildRings();
  scene.add(ringGroup);

  return { scene, terrain, water, runway, town, forest, clouds, ringGroup, rings, ringMaterials: materials };
}
