import * as THREE from 'three';
import { ProceduralTextureSet, createMilestoneBannerTexture } from './textures';
import { PALETTE } from './types';

export interface BirdRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  tailGroup: THREE.Group;
  legsGroup: THREE.Group;
  shieldAura: THREE.Group;
}

export interface TreeRig {
  group: THREE.Group;
  perchLocal: THREE.Vector3;
}

export interface StormCloudRig {
  group: THREE.Group;
  lightning: THREE.Mesh;
  rain: THREE.LineSegments;
  corePuff: THREE.Mesh;
}

export interface UpdraftRig {
  group: THREE.Group;
  helixA: THREE.Mesh;
  helixB: THREE.Mesh;
  ring: THREE.Mesh;
}

function makeFeatherShape(length: number, width: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(length * 0.45, width * 0.65, length, 0);
  s.quadraticCurveTo(length * 0.45, -width * 0.45, 0, 0);
  return s;
}

export function createCardinalBird(textures: ProceduralTextureSet): BirdRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.featherColor,
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.04,
  });

  const darkCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0x67020c,
    roughness: 0.58,
    metalness: 0.05,
  });

  const wingCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0xa63131,
    roughness: 0.52,
    metalness: 0.05,
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xffdad7,
    roughness: 0.82,
    metalness: 0.0,
  });

  const beakMat = new THREE.MeshStandardMaterial({
    color: PALETTE.beak,
    roughness: 0.3,
    metalness: 0.12,
  });

  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.15,
    metalness: 0.0,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: PALETTE.ink,
    roughness: 0.1,
    metalness: 0.1,
  });

  // 1. Primary sculpted ovoid body
  const torsoGeo = new THREE.SphereGeometry(0.46, 24, 18);
  torsoGeo.scale(1.22, 0.92, 0.86);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // 2. Warm cream-rose breast belly patch
  const bellyGeo = new THREE.SphereGeometry(0.36, 20, 14);
  bellyGeo.scale(1.05, 0.78, 0.82);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.position.set(0.12, -0.14, 0);
  bodyGroup.add(belly);

  // 3. Sculpted head + cheeks
  const headGeo = new THREE.SphereGeometry(0.3, 20, 16);
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0.34, 0.2, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  // 4. 3-part Crown Crest feathers (ExtrudeGeometry with bevel)
  const crestShape = makeFeatherShape(0.32, 0.11);
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  crestGeo.center();

  for (let i = 0; i < 3; i++) {
    const tuft = new THREE.Mesh(crestGeo, darkCrimsonMat);
    tuft.position.set(0.2 - i * 0.05, 0.48 - i * 0.03, 0);
    tuft.rotation.z = 2.45 + i * 0.18;
    tuft.scale.setScalar(1 - i * 0.14);
    bodyGroup.add(tuft);
  }

  // 5. Golden upper & lower beak
  const upperBeakGeo = new THREE.ConeGeometry(0.11, 0.28, 12);
  upperBeakGeo.rotateZ(-Math.PI / 2);
  const upperBeak = new THREE.Mesh(upperBeakGeo, beakMat);
  upperBeak.position.set(0.7, 0.19, 0);
  upperBeak.castShadow = true;
  bodyGroup.add(upperBeak);

  const lowerBeakGeo = new THREE.ConeGeometry(0.08, 0.2, 10);
  lowerBeakGeo.rotateZ(-Math.PI / 2);
  const lowerBeak = new THREE.Mesh(lowerBeakGeo, beakMat);
  lowerBeak.position.set(0.66, 0.13, 0);
  lowerBeak.rotation.z = -0.12;
  bodyGroup.add(lowerBeak);

  // 6. Glossy eyes with white catchlights (left + right)
  const scleraGeo = new THREE.SphereGeometry(0.085, 14, 12);
  const pupilGeo = new THREE.SphereGeometry(0.052, 12, 10);
  const glintGeo = new THREE.SphereGeometry(0.02, 8, 8);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0.46, 0.27, side * 0.2);

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0.04, 0, side * 0.035);
    const glint = new THREE.Mesh(glintGeo, scleraMat);
    glint.position.set(0.068, 0.024, side * 0.062);

    eyeGroup.add(sclera, pupil, glint);
    bodyGroup.add(eyeGroup);
  }

  // 7. Articulated Left & Right Wings (layered primary + secondary feathers)
  const wingBaseGeo = new THREE.SphereGeometry(0.24, 16, 12);
  wingBaseGeo.scale(1.35, 0.32, 0.72);

  const primaryFeatherShape = makeFeatherShape(0.55, 0.18);
  const primaryFeatherGeo = new THREE.ExtrudeGeometry(primaryFeatherShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });

  function buildWing(side: 1 | -1): THREE.Group {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(-0.02, 0.08, side * 0.34);

    const covert = new THREE.Mesh(wingBaseGeo, wingCrimsonMat);
    covert.position.set(-0.08, 0, side * 0.14);
    covert.castShadow = true;
    wingPivot.add(covert);

    for (let f = 0; f < 3; f++) {
      const feather = new THREE.Mesh(
        primaryFeatherGeo,
        f === 2 ? darkCrimsonMat : wingCrimsonMat,
      );
      feather.rotation.x = Math.PI / 2;
      feather.rotation.z = side * (1.28 + f * 0.22);
      feather.rotation.y = 0.2;
      feather.position.set(-0.04 - f * 0.1, 0, side * (0.1 + f * 0.05));
      feather.scale.set(1 - f * 0.12, 1, 1);
      feather.castShadow = true;
      wingPivot.add(feather);
    }
    return wingPivot;
  }

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  bodyGroup.add(leftWing, rightWing);

  // 8. Fanned 3-feather Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.48, 0.04, 0);

  const tailShape = makeFeatherShape(0.46, 0.16);
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });

  for (let t = -1; t <= 1; t++) {
    const tailFeather = new THREE.Mesh(tailGeo, darkCrimsonMat);
    tailFeather.rotation.x = Math.PI / 2;
    tailFeather.rotation.z = Math.PI + t * 0.24;
    tailFeather.position.set(0, t * 0.015, t * 0.05);
    tailFeather.castShadow = true;
    tailGroup.add(tailFeather);
  }
  bodyGroup.add(tailGroup);

  // 9. Perched legs & claws
  const legsGroup = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({
    color: PALETTE.ink,
    roughness: 0.7,
    metalness: 0.05,
  });
  const legGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.26, 8);
  const toeGeo = new THREE.CylinderGeometry(0.014, 0.01, 0.14, 6);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(0.02, -0.42, side * 0.12);
    const toeA = new THREE.Mesh(toeGeo, legMat);
    toeA.rotation.z = Math.PI / 2;
    toeA.position.set(0.07, -0.54, side * 0.12);
    const toeB = new THREE.Mesh(toeGeo, legMat);
    toeB.rotation.z = Math.PI / 2;
    toeB.rotation.y = side * 0.35;
    toeB.position.set(0.06, -0.54, side * 0.14);
    legsGroup.add(leg, toeA, toeB);
  }
  bodyGroup.add(legsGroup);

  // 10. Protective Storm Shield Aura (hidden unless shield active)
  const shieldAura = new THREE.Group();
  shieldAura.visible = false;

  const shieldRingMat = new THREE.MeshStandardMaterial({
    color: 0xb4eeb5,
    emissive: 0x36693c,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.032, 10, 36),
    shieldRingMat,
  );
  shieldRing.rotation.x = Math.PI / 2.4;

  const shieldShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.72, 1),
    new THREE.MeshStandardMaterial({
      color: 0xe09f3e,
      emissive: 0x5a8f5e,
      emissiveIntensity: 0.35,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    }),
  );
  shieldAura.add(shieldRing, shieldShell);
  group.add(shieldAura);

  return {
    group,
    bodyGroup,
    leftWing,
    rightWing,
    tailGroup,
    legsGroup,
    shieldAura,
  };
}

export function createAncientOakTree(textures: ProceduralTextureSet): TreeRig {
  const group = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.barkColor,
    bumpMap: textures.barkBump,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.02,
  });

  const hollowMat = new THREE.MeshStandardMaterial({
    color: 0x26180f,
    roughness: 0.95,
    metalness: 0.0,
  });

  // 1. Ground contact shadow disc
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 4.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0.2, 0.03, 0);
  group.add(shadowPlane);

  // 2. Main sculpted trunk (LatheGeometry with gentle organic taper + root flare)
  const trunkPoints = [
    new THREE.Vector2(1.12, 0.0),
    new THREE.Vector2(0.84, 0.65),
    new THREE.Vector2(0.68, 1.8),
    new THREE.Vector2(0.58, 3.2),
    new THREE.Vector2(0.5, 4.6),
    new THREE.Vector2(0.42, 5.8),
  ];
  const trunkGeo = new THREE.LatheGeometry(trunkPoints, 18);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // 3. Flared gnarled roots
  for (let r = 0; r < 4; r++) {
    const angle = (r / 4) * Math.PI * 2 + 0.4;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(angle) * 0.55, 1.0, Math.sin(angle) * 0.55),
      new THREE.Vector3(Math.cos(angle) * 1.05, 0.3, Math.sin(angle) * 1.05),
      new THREE.Vector3(Math.cos(angle) * 1.48, 0.02, Math.sin(angle) * 1.48),
    ]);
    const rootMesh = new THREE.Mesh(
      new THREE.TubeGeometry(rootCurve, 10, 0.16, 8, false),
      barkMat,
    );
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    group.add(rootMesh);
  }

  // 4. Cozy tree hollow on the front face
  const hollowRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.06, 10, 18),
    barkMat,
  );
  hollowRim.position.set(0.05, 2.35, 0.59);
  hollowRim.scale.set(0.85, 1.3, 1);
  group.add(hollowRim);

  const hollowHole = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 12),
    hollowMat,
  );
  hollowHole.position.set(0.05, 2.35, 0.54);
  hollowHole.scale.set(0.85, 1.25, 0.5);
  group.add(hollowHole);

  // 5. Hero Perch Branch extending right toward X+
  const perchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.35, 3.65, 0.0),
    new THREE.Vector3(1.15, 3.82, 0.04),
    new THREE.Vector3(2.05, 3.92, 0.0),
    new THREE.Vector3(2.8, 4.02, -0.02),
  ]);
  const branchMesh = new THREE.Mesh(
    new THREE.TubeGeometry(perchCurve, 18, 0.17, 10, false),
    barkMat,
  );
  branchMesh.castShadow = true;
  branchMesh.receiveShadow = true;
  group.add(branchMesh);

  // Secondary twig + leaves at branch tip
  const twigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.35, 3.96, 0.0),
    new THREE.Vector3(2.75, 4.24, 0.12),
    new THREE.Vector3(3.05, 4.38, 0.16),
  ]);
  const twigMesh = new THREE.Mesh(
    new THREE.TubeGeometry(twigCurve, 8, 0.055, 7, false),
    barkMat,
  );
  twigMesh.castShadow = true;
  group.add(twigMesh);

  const twigLeafMat = new THREE.MeshStandardMaterial({
    color: 0x5a8f5e,
    roughness: 0.72,
    metalness: 0.02,
  });
  const twigLeafGeo = new THREE.SphereGeometry(0.14, 10, 8);
  twigLeafGeo.scale(1.6, 0.45, 0.9);
  for (let l = 0; l < 3; l++) {
    const leaf = new THREE.Mesh(twigLeafGeo, twigLeafMat);
    leaf.position.set(2.85 + l * 0.14, 4.28 + (l % 2) * 0.12, 0.12 - l * 0.06);
    leaf.rotation.z = 0.4 - l * 0.25;
    leaf.castShadow = true;
    group.add(leaf);
  }

  // 6. Volumetric Multi-Layered Oak Canopy (9 organic sculpted foliage clusters)
  const canopySpecs = [
    { x: -1.15, y: 5.55, z: -0.45, r: 1.25, c: 0x274e2c, rough: 0.85 },
    { x: 1.05, y: 5.45, z: -0.4, r: 1.15, c: 0x2d5933, rough: 0.84 },
    { x: -0.85, y: 5.95, z: 0.42, r: 1.32, c: 0x4e8353, rough: 0.76 },
    { x: 0.85, y: 5.85, z: 0.38, r: 1.25, c: 0x36693c, rough: 0.78 },
    { x: -1.4, y: 6.55, z: 0.05, r: 1.08, c: 0x6ca06d, rough: 0.72 },
    { x: 1.18, y: 6.55, z: 0.1, r: 1.05, c: 0x5a8f5e, rough: 0.74 },
    { x: 0.0, y: 6.75, z: 0.15, r: 1.55, c: 0x78ad77, rough: 0.7 },
    { x: 0.25, y: 7.35, z: -0.1, r: 1.02, c: 0x8bc288, rough: 0.68 },
    { x: -0.35, y: 5.65, z: 0.75, r: 0.95, c: 0x5a8f5e, rough: 0.75 },
  ];

  const basePuffGeo = new THREE.IcosahedronGeometry(1, 2);
  const posAttr = basePuffGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const n = 1 + 0.08 * Math.sin(vx * 5.1 + vy * 4.3 + vz * 3.7);
    posAttr.setXYZ(i, vx * n, vy * n, vz * n);
  }
  basePuffGeo.computeVertexNormals();

  for (const spec of canopySpecs) {
    const mat = new THREE.MeshStandardMaterial({
      color: spec.c,
      roughness: spec.rough,
      metalness: 0.02,
    });
    const puff = new THREE.Mesh(basePuffGeo, mat);
    puff.position.set(spec.x, spec.y, spec.z);
    puff.scale.set(spec.r * 1.08, spec.r * 0.92, spec.r);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  }

  // Exact perch coordinate atop the branch
  const perchLocal = new THREE.Vector3(2.05, 4.55, 0.0);
  return { group, perchLocal };
}

export function createFluffyCloud(isBounce = false): THREE.Group {
  const group = new THREE.Group();

  const cloudMat = new THREE.MeshStandardMaterial({
    color: isBounce ? 0xfff8e6 : 0xffffff,
    emissive: isBounce ? 0x523c15 : 0x161c22,
    emissiveIntensity: isBounce ? 0.22 : 0.08,
    roughness: 0.9,
    metalness: 0.0,
  });

  const puffs = [
    { x: -1.05, y: -0.08, z: 0.0, rx: 0.85, ry: 0.62, rz: 0.75 },
    { x: -0.45, y: 0.24, z: 0.1, rx: 0.95, ry: 0.78, rz: 0.82 },
    { x: 0.22, y: 0.34, z: -0.05, rx: 1.05, ry: 0.85, rz: 0.88 },
    { x: 0.88, y: 0.08, z: 0.08, rx: 0.82, ry: 0.65, rz: 0.76 },
    { x: 0.05, y: -0.15, z: 0.0, rx: 1.45, ry: 0.55, rz: 0.78 },
  ];

  const geo = new THREE.SphereGeometry(1, 16, 12);
  for (const p of puffs) {
    const mesh = new THREE.Mesh(geo, cloudMat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.scale.set(p.rx, p.ry, p.rz);
    group.add(mesh);
  }

  if (isBounce) {
    // Warm golden rim crest indicating a bouncy cloud cushion
    const crest = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.06, 8, 28),
      new THREE.MeshStandardMaterial({
        color: PALETTE.gold,
        emissive: 0xc27c18,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.25,
      }),
    );
    crest.rotation.x = Math.PI / 2;
    crest.position.set(0, 0.32, 0);
    crest.scale.set(1.15, 0.72, 1);
    group.add(crest);
  }

  return group;
}

export function createStormCloud(): StormCloudRig {
  const group = new THREE.Group();

  const stormMat = new THREE.MeshStandardMaterial({
    color: 0x484741,
    emissive: 0x1e1d19,
    emissiveIntensity: 0.25,
    roughness: 0.88,
    metalness: 0.05,
  });

  const stormDarkMat = new THREE.MeshStandardMaterial({
    color: 0x31302b,
    roughness: 0.92,
    metalness: 0.04,
  });

  const puffs = [
    { x: -1.1, y: -0.05, z: 0, rx: 0.85, ry: 0.65, rz: 0.8 },
    { x: -0.4, y: 0.32, z: 0.12, rx: 0.98, ry: 0.82, rz: 0.85 },
    { x: 0.35, y: 0.36, z: -0.08, rx: 1.02, ry: 0.86, rz: 0.86 },
    { x: 1.05, y: 0.02, z: 0.06, rx: 0.84, ry: 0.66, rz: 0.76 },
  ];

  const geo = new THREE.SphereGeometry(1, 14, 12);
  let corePuff!: THREE.Mesh;
  puffs.forEach((p, idx) => {
    const m = new THREE.Mesh(geo, idx % 2 === 0 ? stormDarkMat : stormMat);
    m.position.set(p.x, p.y, p.z);
    m.scale.set(p.rx, p.ry, p.rz);
    if (idx === 1) corePuff = m;
    group.add(m);
  });

  // 3D Extruded Golden Lightning Bolt
  const boltShape = new THREE.Shape();
  boltShape.moveTo(-0.1, 0.42);
  boltShape.lineTo(0.28, 0.42);
  boltShape.lineTo(0.06, 0.04);
  boltShape.lineTo(0.36, 0.04);
  boltShape.lineTo(-0.22, -0.62);
  boltShape.lineTo(-0.04, -0.08);
  boltShape.lineTo(-0.3, -0.08);
  boltShape.closePath();

  const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  boltGeo.center();

  const boltMat = new THREE.MeshStandardMaterial({
    color: PALETTE.gold,
    emissive: 0xffb732,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.35,
  });
  const lightning = new THREE.Mesh(boltGeo, boltMat);
  lightning.position.set(0.05, -0.78, 0.15);
  group.add(lightning);

  // Rain streaks beneath the cloud
  const rainPositions: number[] = [];
  for (let i = -3; i <= 3; i++) {
    const rx = i * 0.38;
    const rz = ((i % 3) - 1) * 0.22;
    rainPositions.push(rx, -0.3, rz, rx - 0.12, -0.75, rz);
    rainPositions.push(rx + 0.16, -0.85, rz, rx + 0.04, -1.3, rz);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(rainPositions, 3),
  );
  const rainMat = new THREE.LineBasicMaterial({
    color: 0x628ea3,
    transparent: true,
    opacity: 0.62,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  group.add(rain);

  return { group, lightning, rain, corePuff };
}

export function createGoldenBerry(): THREE.Group {
  const group = new THREE.Group();

  const berryMat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.gold,
    emissive: 0xb06f12,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.15,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const berry = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), berryMat);
  berry.castShadow = true;
  group.add(berry);

  // Leaf cap
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x5a8f5e,
    roughness: 0.65,
    metalness: 0.02,
  });
  const leafGeo = new THREE.SphereGeometry(0.16, 10, 8);
  leafGeo.scale(1.5, 0.35, 0.85);
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.position.set(0.12, 0.36, 0);
  leaf.rotation.z = -0.35;
  group.add(leaf);

  // Tiny stem
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.036, 0.16, 6),
    new THREE.MeshStandardMaterial({ color: PALETTE.ink, roughness: 0.8 }),
  );
  stem.position.set(0, 0.4, 0);
  group.add(stem);

  // Orbiting golden sparkle halo
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.54, 0.024, 8, 28),
    new THREE.MeshStandardMaterial({
      color: 0xffe39c,
      emissive: 0xe09f3e,
      emissiveIntensity: 0.65,
      roughness: 0.3,
      transparent: true,
      opacity: 0.75,
    }),
  );
  halo.rotation.x = Math.PI / 3;
  group.add(halo);

  return group;
}

export function createShieldFeather(): THREE.Group {
  const group = new THREE.Group();

  const vaneShape = makeFeatherShape(0.85, 0.28);
  const vaneGeo = new THREE.ExtrudeGeometry(vaneShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  vaneGeo.center();

  const vaneMat = new THREE.MeshPhysicalMaterial({
    color: 0x62b56e,
    emissive: 0x2a6635,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.32,
    clearcoat: 0.8,
  });

  const feather = new THREE.Mesh(vaneGeo, vaneMat);
  feather.rotation.z = 1.15;
  group.add(feather);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 10, 32),
    new THREE.MeshStandardMaterial({
      color: 0xffe39c,
      emissive: 0xe09f3e,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.4,
    }),
  );
  group.add(ring);

  return group;
}

export function createUpdraftColumn(): UpdraftRig {
  const group = new THREE.Group();

  const makeHelix = (phaseOffset: number, color: number): THREE.Mesh => {
    const pts: THREE.Vector3[] = [];
    const turns = 2.2;
    const steps = 28;
    const height = 3.2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 2 * turns + phaseOffset;
      const radius = 0.68 - Math.sin(t * Math.PI) * 0.14;
      pts.push(
        new THREE.Vector3(
          Math.cos(angle) * radius,
          (t - 0.5) * height,
          Math.sin(angle) * radius,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 36, 0.055, 8, false);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: 0x36693c,
      emissiveIntensity: 0.55,
      roughness: 0.4,
      transparent: true,
      opacity: 0.86,
    });
    return new THREE.Mesh(geo, mat);
  };

  const helixA = makeHelix(0, 0x8ec690);
  const helixB = makeHelix(Math.PI, 0xb4eeb5);

  const glowCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.82, 3.2, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x5a8f5e,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.045, 10, 32),
    new THREE.MeshStandardMaterial({
      color: 0xb4eeb5,
      emissive: 0x36693c,
      emissiveIntensity: 0.6,
      roughness: 0.3,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -1.1;

  group.add(helixA, helixB, glowCol, ring);
  return { group, helixA, helixB, ring };
}

export function createMilestoneArch(label: string): THREE.Group {
  const group = new THREE.Group();

  const archMat = new THREE.MeshStandardMaterial({
    color: 0x8dd5d9,
    emissive: 0x005e62,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.2,
    transparent: true,
    opacity: 0.55,
  });

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(7.2, 0.055, 8, 48, Math.PI),
    archMat,
  );
  arch.position.set(0, -1.2, -1.5);
  group.add(arch);

  const bannerTex = createMilestoneBannerTexture(label);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 0.9),
    new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      depthWrite: false,
    }),
  );
  banner.position.set(4.5, 0.35, -1.2);
  group.add(banner);

  return group;
}

export function groundHeightAt(x: number, z: number): number {
  const distFromTree = Math.hypot(x + 4.2, z);
  const flatten = THREE.MathUtils.smoothstep(distFromTree, 1.5, 5.5);
  return (
    flatten *
    (Math.sin(x * 0.11) * 0.45 +
      Math.cos(z * 0.14) * 0.4 +
      Math.sin((x + z) * 0.06) * 0.35)
  );
}

export interface SkyEnvironmentProps {
  sunGroup: THREE.Group;
  sunBeams: THREE.Group;
  motes: THREE.Points;
  stars: THREE.Points;
  groundGroup: THREE.Group;
}

export function createMeadowAndSkyProps(
  textures: ProceduralTextureSet,
): SkyEnvironmentProps {
  const groundGroup = new THREE.Group();

  // 1. Extended Rolling Meadow Terrain (natural perimeter fading into fog)
  const terrainGeo = new THREE.PlaneGeometry(180, 180, 48, 48);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.meadowColor,
    roughness: 0.92,
    metalness: 0.0,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  groundGroup.add(terrain);

  // 2. InstancedMesh Meadow Wildflowers & Grass Tufts
  const tuftGeo = new THREE.ConeGeometry(0.08, 0.42, 5);
  tuftGeo.translate(0, 0.21, 0);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
  });
  const tuftCount = 240;
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();

  for (let i = 0; i < tuftCount; i++) {
    const gx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const gz = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const x = (gx - 0.5) * 42;
    const z = (gz - 0.5) * 24 - 4;
    const y = groundHeightAt(x, z);
    dummy.position.set(x, y, z);
    dummy.rotation.set(
      (Math.sin(i) * 0.2),
      i * 1.1,
      (Math.cos(i) * 0.2),
    );
    const sc = 0.85 + (i % 5) * 0.08;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);

    if (i % 7 === 0) {
      c.setHex(0xfffdf7);
    } else if (i % 11 === 0) {
      c.setHex(0xe09f3e);
    } else {
      c.setHex(i % 2 === 0 ? 0x36693c : 0x5a8f5e);
    }
    tufts.setColorAt(i, c);
  }
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  tufts.computeBoundingSphere();
  groundGroup.add(tufts);

  // 3. Distant Mountain Ridges (natural horizon perimeter, no boxed walls)
  const mountainMatFar = new THREE.MeshStandardMaterial({
    color: 0xc9ddd9,
    roughness: 0.95,
    metalness: 0.0,
  });
  const mountainMatMid = new THREE.MeshStandardMaterial({
    color: 0xa8c7b2,
    roughness: 0.92,
    metalness: 0.0,
  });

  const mountainGeo = new THREE.ConeGeometry(1, 1, 7);
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 1.4 - Math.PI * 1.2;
    const dist = 42 + (i % 3) * 14;
    const mx = Math.cos(angle) * dist;
    const mz = Math.sin(angle) * dist - 14;
    const mh = 6 + (i % 4) * 3.5;
    const mr = 9 + (i % 3) * 4;
    const m = new THREE.Mesh(
      mountainGeo,
      i % 2 === 0 ? mountainMatFar : mountainMatMid,
    );
    m.position.set(mx, mh * 0.42 - 0.5, mz);
    m.scale.set(mr, mh, mr * 0.8);
    m.rotation.y = i * 0.7;
    groundGroup.add(m);
  }

  // 4. Sun Disc + Halo + Diagonal Sunbeams
  const sunGroup = new THREE.Group();
  sunGroup.position.set(14, 15, -36);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }),
  );
  sunGroup.add(sunDisc);

  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color: 0xfff4d6,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
    }),
  );
  sunHalo.scale.set(16, 16, 1);
  sunGroup.add(sunHalo);

  const sunBeams = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff7df,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  for (let b = 0; b < 3; b++) {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.4 + b * 0.7, 36, 12, 1, true),
      beamMat,
    );
    beam.position.set(-4 - b * 4.5, -14, 4);
    beam.rotation.z = -0.45 - b * 0.08;
    sunBeams.add(beam);
  }
  sunGroup.add(sunBeams);

  // 5. Floating Golden Sun-Motes
  const moteCount = 90;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (Math.random() - 0.5) * 28;
    motePositions[i * 3 + 1] = Math.random() * 24;
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xfff3cc,
      size: 0.14,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );

  // 6. High-Altitude Stratosphere Stars (fade in at high altitude)
  const starCount = 160;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (Math.random() - 0.5) * 70;
    starPositions[i * 3 + 1] = (Math.random() - 0.5) * 40;
    starPositions[i * 3 + 2] = -25 - Math.random() * 25;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0xfff8e7,
      size: 0.18,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false,
    }),
  );

  return {
    sunGroup,
    sunBeams,
    motes,
    stars,
    groundGroup,
  };
}
