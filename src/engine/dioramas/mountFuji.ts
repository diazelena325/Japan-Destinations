import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle } from '../physics';
import { createCloudPuffTexture } from '../textures';
import { createCircularBasePlate, createToriiGate, DioramaInstance, disposeGroupResources } from './dioramaBase';

/**
 * Deterministic Mount Fuji volcanic cone + carved Yoshida Trail switchback heightfield.
 * Summit crater rim sits at y = 32.0m (representing 3,776m); 5th Station sits at y = 19.5m (2,300m).
 */
export function fujiHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r >= 46.5) return 0;

  // Base iconic concave volcanic cone rising toward crater rim at r = 3.2m
  const rimR = 3.2;
  let baseH: number;
  if (r < rimR) {
    // Crater bowl
    const craterT = r / rimR;
    baseH = 29.8 + 2.2 * craterT * craterT;
  } else {
    const normR = (r - rimR) / (46.5 - rimR);
    // Smooth catenary volcanic slope
    baseH = 32.0 * Math.pow(1 - normR, 1.32);
    // Subtle volcanic gullies outside the trail
    const angle = Math.atan2(z, x);
    const gully = Math.sin(angle * 9 + r * 0.14) * 0.42 * Math.sin(normR * Math.PI);
    baseH += gully;
  }

  // Carved switchback Yoshida trail from (0, 28) -> 5th station (0, 16.5) -> summit (0, 3.2)
  // Smooth spiral trajectory parameterized by radius r in [3.2, 30]
  if (r >= 3.0 && r <= 31.0) {
    const u = (30.0 - r) / (30.0 - 3.2); // 0 at trail start, 1 at summit
    // Target angle winds 1.25 turns with gentle zigzag waves
    const trailAngle = Math.PI * 0.5 + u * Math.PI * 2.0 + Math.sin(u * Math.PI * 5) * 0.35;
    const ptAngle = Math.atan2(z, x);
    let dAngle = ptAngle - trailAngle;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;

    const arcDist = Math.abs(dAngle) * r;
    if (arcDist < 3.2) {
      const blend = 1 - THREE.MathUtils.smoothstep(arcDist, 1.2, 3.2);
      const trailTargetH = 11.2 + u * (32.0 - 11.2);
      baseH = THREE.MathUtils.lerp(baseH, trailTargetH, blend * 0.88);
    }
  }

  return Math.max(0, baseH);
}

export function buildMountFujiDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'MountFujiDiorama';

  const basePlate = createCircularBasePlate(materials, 0xb45309);
  group.add(basePlate);

  // 1. Multi-resolution volcanic terrain mesh (112x112 grid)
  const terrainSize = 94;
  const segs = 112;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cForest = new THREE.Color(0x2d4029);
  const cBasalt = new THREE.Color(0x3b3538);
  const cScoria = new THREE.Color(0x5b3b34);
  const cSnow = new THREE.Color(0xf4f8ff);
  const _tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = fujiHeightAt(x, z);
    pos.setY(i, y);

    const r = Math.hypot(x, z);
    const noise = Math.sin(x * 0.45) * Math.cos(z * 0.45) * 1.4;
    if (y > 22.8 + noise) {
      const snowBlend = THREE.MathUtils.smoothstep(y, 22.2 + noise, 25.5 + noise);
      _tmp.copy(cBasalt).lerp(cSnow, snowBlend);
    } else if (y > 9.5) {
      const scoriaMix = THREE.MathUtils.smoothstep(y, 9.5, 19.5) * 0.55;
      _tmp.copy(cBasalt).lerp(cScoria, scoriaMix);
    } else {
      const forestMix = THREE.MathUtils.smoothstep(r, 27, 41);
      _tmp.copy(cBasalt).lerp(cForest, forestMix);
    }
    colors[i * 3] = _tmp.r;
    colors[i * 3 + 1] = _tmp.g;
    colors[i * 3 + 2] = _tmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = materials.createFujiTerrainMaterial();
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  terrainMesh.userData.surface = 'basalt';
  group.add(terrainMesh);

  // 2. Sea of Clouds (Unkai) volumetric drifting layer + cloud puffs
  const cloudTimeUniform = { value: 0 };
  const unkaiMat = materials.createUnkaiCloudMaterial(cloudTimeUniform);
  const unkaiGeo = new THREE.RingGeometry(15.5, 48.5, 64, 14);
  unkaiGeo.rotateX(-Math.PI / 2);
  const unkaiMesh = new THREE.Mesh(unkaiGeo, unkaiMat);
  unkaiMesh.position.y = 16.2;
  unkaiMesh.renderOrder = 3;
  group.add(unkaiMesh);

  const cloudTex = createCloudPuffTexture();
  const puffMat = materials.track(
    new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const puffCount = 36;
  const puffGeo = new THREE.PlaneGeometry(11, 6.5);
  const puffInstances = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
  puffInstances.renderOrder = 4;
  const puffSeeds: { angle: number; radius: number; y: number; speed: number; scale: number }[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < puffCount; i++) {
    const angle = (i / puffCount) * Math.PI * 2 + (i % 3) * 0.25;
    const radius = 21 + (i % 5) * 5.2;
    const y = 15.2 + (i % 4) * 0.9;
    const scale = 0.85 + (i % 4) * 0.25;
    puffSeeds.push({ angle, radius, y, speed: 0.03 + (i % 3) * 0.015, scale });
    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    dummy.rotation.set(-Math.PI / 2 + 0.12, angle, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    puffInstances.setMatrixAt(i, dummy.matrix);
  }
  puffInstances.instanceMatrix.needsUpdate = true;
  puffInstances.frustumCulled = false;
  group.add(puffInstances);

  // 3. Cultural Architecture: Vermilion Torii Gates + Yamagoya Mountain Huts
  const lacquerMat = materials.createToriiLacquerMaterial();
  const darkWoodMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x2a1d19, roughness: 0.78, metalness: 0.04 }),
  );
  const stoneMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x5c626d, roughness: 0.88, metalness: 0.02 }),
  );

  const obstacles: CylinderObstacle[] = [];

  // 5th Station Torii Gate (at [0, 19.5, 16.5])
  const fifthToriiY = fujiHeightAt(0, 16.5);
  const fifthTorii = createToriiGate(lacquerMat, darkWoodMat, stoneMat, 1.15);
  fifthTorii.position.set(0, fifthToriiY, 16.5);
  group.add(fifthTorii);
  obstacles.push(
    { x: -1.7, z: 16.5, minY: fifthToriiY, maxY: fifthToriiY + 5.5, radius: 0.45 },
    { x: 1.7, z: 16.5, minY: fifthToriiY, maxY: fifthToriiY + 5.5, radius: 0.45 },
  );

  // Summit Torii Gate (at [0, 32.0, 3.2])
  const summitY = fujiHeightAt(0, 3.2);
  const summitTorii = createToriiGate(lacquerMat, darkWoodMat, stoneMat, 1.0);
  summitTorii.position.set(0, summitY, 3.2);
  group.add(summitTorii);
  obstacles.push(
    { x: -1.5, z: 3.2, minY: summitY, maxY: summitY + 5, radius: 0.4 },
    { x: 1.5, z: 3.2, minY: summitY, maxY: summitY + 5, radius: 0.4 },
  );

  // Mountain Huts (Yamagoya) with glowing lanterns
  const lanternMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0xffd28a,
      emissive: new THREE.Color(0xff9436),
      emissiveIntensity: 0.4,
      roughness: 0.3,
    }),
  );
  const hutLights: THREE.PointLight[] = [];

  const addYamagoya = (hx: number, hz: number, rotY: number) => {
    const hy = fujiHeightAt(hx, hz);
    const hut = new THREE.Group();
    hut.position.set(hx, hy, hz);
    hut.rotation.y = rotY;

    const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 2.8), stoneMat);
    stoneBase.position.y = 0.35;
    stoneBase.receiveShadow = true;

    const walls = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 2.4), darkWoodMat);
    walls.position.y = 1.65;
    walls.castShadow = true;

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.25, 4), stoneMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.1;
    roof.castShadow = true;

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.42, 8), lanternMat);
    lantern.position.set(0, 2.1, 1.38);

    const light = new THREE.PointLight(0xffa447, 0.4, 14, 1.8);
    light.position.set(0, 2.2, 1.6);
    hutLights.push(light);

    hut.add(stoneBase, walls, roof, lantern, light);
    group.add(hut);
    obstacles.push({ x: hx, z: hz, minY: hy, maxY: hy + 4, radius: 2.0 });
  };

  addYamagoya(-4.5, 22.0, 0.35);
  addYamagoya(6.2, 6.4, -0.75);

  // 4. Instanced Trail Guide Posts along Yoshida Switchbacks
  const postCount = 26;
  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.25, 6);
  postGeo.translate(0, 0.625, 0);
  const postMesh = new THREE.InstancedMesh(postGeo, lacquerMat, postCount);
  postMesh.castShadow = true;

  for (let i = 0; i < postCount; i++) {
    const u = i / (postCount - 1);
    const r = THREE.MathUtils.lerp(29.5, 3.8, u);
    const angle = Math.PI * 0.5 + u * Math.PI * 2.0 + Math.sin(u * Math.PI * 5) * 0.35;
    // Offset slightly to right shoulder of trail
    const px = Math.cos(angle) * r + Math.cos(angle + 1.57) * 1.1;
    const pz = Math.sin(angle) * r + Math.sin(angle + 1.57) * 1.1;
    const py = fujiHeightAt(px, pz);
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    postMesh.setMatrixAt(i, dummy.matrix);
  }
  postMesh.instanceMatrix.needsUpdate = true;
  postMesh.computeBoundingSphere();
  group.add(postMesh);

  // 5. Instanced Subalpine Pines around foothills
  const pineCount = 72;
  const pineGeo = new THREE.ConeGeometry(1.1, 3.6, 7);
  pineGeo.translate(0, 1.8, 0);
  const pineMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 }),
  );
  const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, pineCount);
  pineMesh.castShadow = true;
  pineMesh.receiveShadow = true;
  const pineColor = new THREE.Color();

  for (let i = 0; i < pineCount; i++) {
    const angle = (i / pineCount) * Math.PI * 2 + (i % 5) * 0.19;
    const radius = 32 + (i % 7) * 2.0;
    const px = Math.cos(angle) * radius;
    const pz = Math.sin(angle) * radius;
    const py = fujiHeightAt(px, pz);
    const s = 0.85 + ((i * 37) % 30) / 100;

    dummy.position.set(px, py - 0.1, pz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(s, s * (0.9 + (i % 3) * 0.12), s);
    dummy.updateMatrix();
    pineMesh.setMatrixAt(i, dummy.matrix);

    pineColor.setHSL(0.34 + ((i % 5) - 2) * 0.015, 0.36, 0.19 + (i % 4) * 0.025);
    pineMesh.setColorAt(i, pineColor);
  }
  pineMesh.instanceMatrix.needsUpdate = true;
  if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
  pineMesh.computeBoundingSphere();
  group.add(pineMesh);

  return {
    id: 'fuji',
    group,
    physics: {
      walkableMeshes: [terrainMesh],
      obstacles,
      guardrails: [],
      heightFallback: fujiHeightAt,
    },
    update: (elapsedTime, nightFactor) => {
      cloudTimeUniform.value = elapsedTime;

      // Drift Unkai cloud puffs lazily
      for (let i = 0; i < puffCount; i++) {
        const s = puffSeeds[i];
        const a = s.angle + elapsedTime * s.speed;
        dummy.position.set(Math.cos(a) * s.radius, s.y + Math.sin(elapsedTime * 0.7 + i) * 0.3, Math.sin(a) * s.radius);
        dummy.rotation.set(-Math.PI / 2 + 0.1, a, 0);
        dummy.scale.setScalar(s.scale);
        dummy.updateMatrix();
        puffInstances.setMatrixAt(i, dummy.matrix);
      }
      puffInstances.instanceMatrix.needsUpdate = true;

      // Warm mountain hut lanterns intensify from Twilight into Night
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.25, 0.9);
      lanternMat.emissiveIntensity = 0.4 + glow * 3.2;
      for (let i = 0; i < hutLights.length; i++) {
        hutLights[i].intensity = 0.3 + glow * 5.2;
      }
    },
    dispose: () => {
      disposeGroupResources(group);
      cloudTex.dispose();
    },
  };
}
