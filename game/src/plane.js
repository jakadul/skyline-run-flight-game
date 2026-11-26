// The aircraft model: a light two-seat prop plane built from primitives, so it
// reads as "built" rather than drawn. Fuselage, high wing, tailplane, fin,
// spinning propeller and a nav-light pair. Names and colours are original.
import * as THREE from './vendor/three.min.js';

/** Build the plane group. Returns {group, propeller, wings}. */
export function buildPlane() {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhongMaterial({ color: 0xe8eae4, shininess: 42, specular: 0x303030 });
  const accentMat = new THREE.MeshPhongMaterial({ color: 0x2f7fb5, shininess: 60, specular: 0x555555 });
  const trimMat = new THREE.MeshPhongMaterial({ color: 0xd6d9d2, shininess: 20 });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x23262b, shininess: 80 });

  // Fuselage: a capsule stretched along -z (the nose points -z).
  const fus = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 9.5, 8, 16), bodyMat);
  fus.rotation.x = Math.PI / 2;
  fus.position.z = 0.5;
  group.add(fus);

  // Striped accent band along the fuselage side.
  const band = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.5, 7.2), accentMat);
  band.position.set(0, 0.15, 0.4);
  group.add(band);

  // Cowling at the nose.
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.25, 2.2, 16), accentMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.z = -6.1;
  group.add(cowl);

  // High wing: one slab across the top, with a slight dihedral look by two halves.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.42, 3.1), bodyMat);
    wing.position.set(side * 5.0, 0.9, -0.2);
    wing.rotation.z = side * 0.06;
    group.add(wing);
    // Wingtip nav light: red left, green right.
    const light = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 8, 8),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff4d4d : 0x4dff7a }),
    );
    light.position.set(side * 9.6, 0.95, -0.2);
    group.add(light);
  }

  // Tailplane and fin.
  const tail = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.34, 2.0), bodyMat);
  tail.position.set(0, 0.4, 5.6);
  group.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.4, 2.2), accentMat);
  fin.position.set(0, 1.6, 5.8);
  group.add(fin);

  // Steerable main gear (simple struts) so a landing reads.
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.0, 6), trimMat);
    strut.position.set(side * 2.2, -1.6, 0.3);
    group.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10), darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 2.2, -2.55, 0.3);
    group.add(wheel);
  }
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.34, 10), darkMat);
  noseWheel.rotation.z = Math.PI / 2;
  noseWheel.position.set(0, -2.35, -5.6);
  group.add(noseWheel);

  // Propeller: two thin blades on a hub, spun each frame.
  const propeller = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), darkMat);
  propeller.add(hub);
  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.1), darkMat);
    blade.position.y = side * 1.9;
    propeller.add(blade);
  }
  propeller.position.z = -7.3;
  group.add(propeller);

  return { group, propeller };
}
