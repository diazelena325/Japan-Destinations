import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle } from '../physics';
import { createCircularBasePlate, DioramaInstance, disposeGroupResources } from './dioramaBase';

/**
 * Deterministic Kyoto Kinugasa hill heightfield rising behind Kyoko-chi Mirror Pond
 * toward Sekka-tei Teahouse Overlook ([-19, 18.0, -18] -> 108m).
 */
export function kinkakujiHeightAt(x: number, z: number): number {
  const distPond = Math.hypot(x - 2, z - 5);
  if (distPond < 13.5) return 0.16;

  // Gentle rise in the northwest quadrant toward Sekka-tei hill
  const hillDist = Math.hypot(x + 19, z + 18);
  if (hillDist > 34) return 0.24;
  const norm = hillDist / 34;
  let h = 18.0 * Math.pow(1 - norm, 1.25);

  // Smooth garden path from (5.5, 11.5) -> (-16, -4) -> (-19, -18)
  if (x < 7 && z < 13) {
    const pathT = THREE.MathUtils.clamp((-x + 5.5) / 24.5, 0, 1);
    const targetZ = THREE.MathUtils.lerp(11.5, -18.0, pathT);
    const dPath = Math.abs(z - targetZ);
    if (dPath < 3.4) {
      const blend = 1 - THREE.MathUtils.smoothstep(dPath, 1.3, 3.4);
      const pathH = 0.4 + pathT * 17.6;
      h = THREE.MathUtils.lerp(h, pathH, blend * 0.9);
    }
  }
  return Math.max(0.22, h);
}

export function buildKinkakujiDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'KinkakujiDiorama';

  const basePlate = createCircularBasePlate(materials, 0xeab308);
  group.add(basePlate);

  const walkableMeshes: THREE.Object3D[] = [];
  const obstacles: CylinderObstacle[] = [];

  // 1. Kyoto Moss & Kinugasa Hillside Garden Mesh
  const segs = 92;
  const groundGeo = new THREE.PlaneGeometry(88, 88, segs, segs);
  groundGeo.rotateX(-Math.PI / 2);

  const pos = groundGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMoss = new THREE.Color(0x3a6b35);
  const cGravel = new THREE.Color(0xa6a39a);
  const cMapleBed = new THREE.Color(0x52632e);
  const _tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = Math.hypot(x, z) > 46 ? 0.14 : kinkakujiHeightAt(x, z);
    pos.setY(i, y);

    if (y < 0.25 && x > 3 && z > 6) {
      _tmp.copy(cGravel);
    } else if (y > 8) {
      _tmp.copy(cMoss).lerp(cMapleBed, 0.45);
    } else {
      _tmp.copy(cMoss);
    }
    colors[i * 3] = _tmp.r;
    colors[i * 3 + 1] = _tmp.g;
    colors[i * 3 + 2] = _tmp.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = materials.createMossGraniteMaterial();
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  groundMesh.castShadow = true;
  groundMesh.userData.surface = 'moss';
  group.add(groundMesh);
  walkableMeshes.push(groundMesh);

  // 2. Kyoko-chi (Mirror Pond) + Ashihara-jima Pine Islands
  const pondMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x164a41),
      roughness: 0.06,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.33,
    }),
  );
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 0.16, 48), pondMat);
  pond.position.set(2.0, 0.22, 5.0);
  pond.receiveShadow = true;
  group.add(pond);

  const stoneMat = materials.createCastleStoneMaterial();
  const island = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 1), stoneMat);
  island.scale.set(1.4, 0.35, 1.0);
  island.position.set(5.0, 0.35, 6.2);
  group.add(island);

  // 3. Composite Golden Pavilion (Shariden) with OpenPBR Gold Leaf upper tiers
  const darkTimberMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x302119, roughness: 0.72, metalness: 0.05 }),
  );
  const goldLeafMat = materials.createGoldLeafMaterial();
  const shingleRoofMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x262423, roughness: 0.65, metalness: 0.1 }),
  );

  const pavilion = new THREE.Group();
  pavilion.position.set(0, 0.3, -2.5);

  const stonePlinth = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.65, 6.8), stoneMat);
  stonePlinth.position.y = 0.32;

  // 1st Floor: Shinden wooden hall + verandah
  const floor1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 5.6), darkTimberMat);
  floor1.position.y = 1.7;
  floor1.castShadow = true;
  const eave1 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 7.0), shingleRoofMat);
  eave1.position.y = 2.85;
  eave1.castShadow = true;

  // 2nd Floor: Gilded Gold Leaf Choon-kaku
  const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.1, 5.2), goldLeafMat);
  floor2.position.y = 4.0;
  floor2.castShadow = true;
  const eave2 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.24, 6.5), shingleRoofMat);
  eave2.position.y = 5.1;
  eave2.castShadow = true;

  // 3rd Floor: Gilded Kukkyo-cho + Pyramidal Roof + Golden Phoenix Finial
  const floor3 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.0, 4.2), goldLeafMat);
  floor3.position.y = 6.2;
  floor3.castShadow = true;
  const topRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.1, 4), shingleRoofMat);
  topRoof.rotation.y = Math.PI / 4;
  topRoof.scale.set(1.1, 1, 0.96);
  topRoof.position.y = 8.2;
  topRoof.castShadow = true;

  const phoenixBase = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), goldLeafMat);
  phoenixBase.position.y = 9.35;
  const phoenixWing = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 6), goldLeafMat);
  phoenixWing.position.y = 9.85;

  pavilion.add(stonePlinth, floor1, eave1, floor2, eave2, floor3, topRoof, phoenixBase, phoenixWing);
  group.add(pavilion);
  obstacles.push({ x: 0, z: -2.5, minY: 0, maxY: 10, radius: 4.5 });

  // 4. Sekka-tei Teahouse Overlook at Kinugasa Hill Summit ([-19, 18, -18])
  const sekkaY = kinkakujiHeightAt(-19, -18);
  const teahouseDeck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 4.2), darkTimberMat);
  teahouseDeck.position.set(-19, sekkaY + 0.15, -18);
  teahouseDeck.userData.surface = 'wood';
  const teahouseRoof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.6, 4), shingleRoofMat);
  teahouseRoof.rotation.y = Math.PI / 4;
  teahouseRoof.position.set(-19, sekkaY + 3.2, -18);
  group.add(teahouseDeck, teahouseRoof);
  walkableMeshes.push(teahouseDeck);

  // 5. Instanced Kyoto Black Pines & Autumn Crimson Maples
  const treeCount = 56;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.1, 6);
  trunkGeo.translate(0, 1.05, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.5, 1);
  crownGeo.translate(0, 2.75, 0);
  const crownMat = materials.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, darkTimberMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2;
    const radius = 18.5 + (i % 5) * 4.5;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const ty = kinkakujiHeightAt(tx, tz);
    const s = 0.82 + (i % 4) * 0.12;

    dummy.position.set(tx, ty - 0.1, tz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);

    if (i % 3 === 0) {
      tint.setHSL(0.03 + (i % 3) * 0.015, 0.78, 0.44);
    } else {
      tint.setHSL(0.36, 0.42, 0.21 + (i % 4) * 0.03);
    }
    crowns.setColorAt(i, tint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // 2 Warm Golden Pavilion / Teahouse Illumination PointLights
  const goldSpot = new THREE.PointLight(0xffd27a, 0.35, 34, 1.4);
  goldSpot.position.set(2, 5.5, 6);
  const teahouseLight = new THREE.PointLight(0xffa952, 0.25, 22, 1.6);
  teahouseLight.position.set(-19, sekkaY + 2.1, -18);
  group.add(goldSpot, teahouseLight);

  return {
    id: 'kinkakuji',
    group,
    physics: {
      walkableMeshes,
      obstacles,
      guardrails: [],
      heightFallback: kinkakujiHeightAt,
    },
    update: (_elapsedTime, nightFactor) => {
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.18, 0.85);
      goldSpot.intensity = 0.3 + glow * 10.5;
      teahouseLight.intensity = 0.25 + glow * 5.5;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
