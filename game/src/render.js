// Scene lighting: a warm low sun with a soft ambient fill and a hemisphere light
// tinted sky-to-ground, plus a sky dome gradient so the horizon reads at distance.
import * as THREE from './vendor/three.min.js';
import { SKY, WORLD } from './config.js';

export function buildLighting(scene) {
  const hemi = new THREE.HemisphereLight(0xbcd6ea, 0x5a6448, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d0, 1.35);
  const [sx, sy, sz] = WORLD.sunDirection;
  sun.position.set(sx * 1000, sy * 1000, sz * 1000);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x93b3d0, 0.35);
  fill.position.set(-500, 300, 700);
  scene.add(fill);

  // Sky dome: a large inside-out sphere with a vertical gradient shader.
  const geo = new THREE.SphereGeometry(WORLD.fogFar * 2.4, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(SKY.topColor) },
      bottom: { value: new THREE.Color(SKY.horizonColor) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 bottom;
      varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geo, mat);
  scene.add(dome);

  return { sun, hemi, fill, dome };
}
