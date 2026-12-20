import * as THREE from 'three';

// A neutral, procedurally built mannequin (about 1.75 m) shown until someone uploads their own 3D scan.
// Lathe-turned torso like a tailor's dress form, capsule limbs in a relaxed A-pose.

export function createMannequin(color = '#b9bfc8'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'mannequin';
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.02 });

  // Torso profile: [radius, height] from hips (0.86 m) up to the base of the neck (1.47 m).
  const profile: [number, number][] = [
    [0.0, 0.84],
    [0.12, 0.845],
    [0.165, 0.87],
    [0.175, 0.93],
    [0.16, 1.0],
    [0.135, 1.07],
    [0.14, 1.14],
    [0.165, 1.24],
    [0.18, 1.33],
    [0.17, 1.4],
    [0.12, 1.45],
    [0.06, 1.47],
    [0.0, 1.475]
  ];
  const torsoGeo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    48
  );
  const torso = new THREE.Mesh(torsoGeo, mat);
  torso.scale.set(1, 1, 0.68); // flatten front-to-back
  group.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.12, 24), mat);
  neck.position.set(0, 1.52, 0);
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 24), mat);
  head.scale.set(0.9, 1.18, 1);
  head.position.set(0, 1.66, 0.005);
  group.add(head);

  const limb = (radius: number, length: number) => new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 8, 20), mat);

  for (const side of [-1, 1]) {
    const thigh = limb(0.07, 0.36);
    thigh.position.set(side * 0.085, 0.64, 0);
    thigh.rotation.z = side * 0.03;
    group.add(thigh);

    const shin = limb(0.052, 0.36);
    shin.position.set(side * 0.095, 0.25, 0);
    group.add(shin);

    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.12, 6, 16), mat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(side * 0.098, 0.04, 0.05);
    group.add(foot);

    const upperArm = limb(0.045, 0.24);
    upperArm.position.set(side * 0.235, 1.24, 0);
    upperArm.rotation.z = side * 0.22;
    group.add(upperArm);

    const forearm = limb(0.037, 0.22);
    forearm.position.set(side * 0.29, 0.98, 0.01);
    forearm.rotation.z = side * 0.14;
    group.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 16), mat);
    hand.scale.set(0.7, 1.25, 0.45);
    hand.position.set(side * 0.31, 0.82, 0.015);
    group.add(hand);
  }

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}
