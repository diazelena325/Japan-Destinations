import * as THREE from 'three';
import { DIORAMA_BASE_DEPTH, DIORAMA_RADIUS } from '../constants';
import { MaterialFactory } from '../materials';
import { DioramaPhysicsData } from '../physics';
import { DestinationId, SkytreeTheme } from '../../types/explorer';

export interface DioramaInstance {
  id: DestinationId;
  group: THREE.Group;
  physics: DioramaPhysicsData;
  update: (elapsedTime: number, nightFactor: number, skytreeTheme: SkytreeTheme) => void;
  dispose: () => void;
}

/**
 * Creates the standardized 50m-radius, 5m-deep circular diorama plinth with chamfered brass/anodized trim.
 */
export function createCircularBasePlate(materials: MaterialFactory, rimColorHex: number): THREE.Group {
  const baseGroup = new THREE.Group();
  baseGroup.name = 'DioramaBasePlate';

  const plateGeo = new THREE.CylinderGeometry(DIORAMA_RADIUS, DIORAMA_RADIUS * 0.96, DIORAMA_BASE_DEPTH, 64);
  const plateMat = materials.createDioramaBaseMaterial();
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.y = -DIORAMA_BASE_DEPTH / 2;
  plate.receiveShadow = true;
  plate.userData.surface = 'pavement';

  const rimGeo = new THREE.TorusGeometry(DIORAMA_RADIUS, 0.38, 12, 64);
  const rimMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(rimColorHex),
      roughness: 0.32,
      metalness: 0.78,
      clearcoat: 0.4,
    }),
  );
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.04;

  baseGroup.add(plate, rim);
  return baseGroup;
}

/**
 * Composite 7-part traditional Japanese Torii gate pivoted at bottom-center (0, 0, 0).
 */
export function createToriiGate(
  lacquerMat: THREE.Material,
  darkWoodMat: THREE.Material,
  stoneMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const torii = new THREE.Group();

  // 1-2: Stone pedestal bases (Kamebara)
  const baseGeo = new THREE.CylinderGeometry(0.32, 0.4, 0.5, 8);
  const leftBase = new THREE.Mesh(baseGeo, stoneMat);
  leftBase.position.set(-1.5, 0.25, 0);
  leftBase.castShadow = true;
  const rightBase = new THREE.Mesh(baseGeo, stoneMat);
  rightBase.position.set(1.5, 0.25, 0);
  rightBase.castShadow = true;

  // 3-4: Vermilion pillars (Hashira)
  const pillarGeo = new THREE.CylinderGeometry(0.22, 0.26, 4.1, 10);
  const leftPillar = new THREE.Mesh(pillarGeo, lacquerMat);
  leftPillar.position.set(-1.5, 2.3, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(pillarGeo, lacquerMat);
  rightPillar.position.set(1.5, 2.3, 0);
  rightPillar.castShadow = true;

  // 5: Tie beam (Nuki)
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.26, 0.26), lacquerMat);
  nuki.position.set(0, 3.35, 0);
  nuki.castShadow = true;

  // 6: Upper lintel (Shimaki + Kasagi)
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.28, 0.36), lacquerMat);
  shimaki.position.set(0, 4.15, 0);
  shimaki.castShadow = true;

  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.24, 0.46), darkWoodMat);
  kasagi.position.set(0, 4.4, 0);
  kasagi.castShadow = true;

  // 7: Center plaque (Gakuzuka)
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.28), darkWoodMat);
  plaque.position.set(0, 3.75, 0.04);

  torii.add(leftBase, rightBase, leftPillar, rightPillar, nuki, shimaki, kasagi, plaque);
  torii.scale.setScalar(scale);
  return torii;
}

export function disposeGroupResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
