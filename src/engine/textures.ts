import * as THREE from 'three';

export type NanoBananaTextureId =
  | 'nb_fuji_basalt'
  | 'nb_fuji_snow'
  | 'nb_torii_lacquer'
  | 'nb_tower_steel'
  | 'nb_skytree_panel'
  | 'nb_urban_ground'
  | 'nb_unkai_cloud'
  | 'nb_moss_granite'
  | 'nb_castle_stone';

export interface NanoBananaTextureSet {
  id: NanoBananaTextureId;
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(u * freq, v * freq, freq, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildNormalAndRoughness(
  heightField: Float32Array,
  roughField: Float32Array,
  size: number,
  normalStrength: number,
  maxAnisotropy: number,
  repeat: number,
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];

      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;

      const rByte = Math.max(0, Math.min(255, Math.round(roughField[y * size + x] * 255)));
      roughData[idx] = rByte;
      roughData[idx + 1] = rByte;
      roughData[idx + 2] = rByte;
      roughData[idx + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeat, repeat);
  normalMap.anisotropy = maxAnisotropy;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat, repeat);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Generates shadow-free top-down Nano Banana PBR texture sets (Albedo sRGB, Normal Linear, Roughness Linear)
 */
export function createNanoBananaTextureSet(
  id: NanoBananaTextureId,
  maxAnisotropy: number,
  repeat = 4,
): NanoBananaTextureSet {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const pixels = img.data;

  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  let normalStrength = 2.0;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const p = i * 4;

      if (id === 'nb_fuji_basalt') {
        const macro = tileableFbm(u, v, 6, 4, 11);
        const grit = tileableFbm(u, v, 24, 3, 29);
        const h = macro * 0.65 + grit * 0.35;
        heightField[i] = h;
        roughField[i] = 0.78 + (1 - h) * 0.18;
        const warm = grit > 0.62 ? 12 : 0;
        pixels[p] = Math.round(52 + h * 34 + warm);
        pixels[p + 1] = Math.round(46 + h * 30 + warm * 0.4);
        pixels[p + 2] = Math.round(48 + h * 28);
        pixels[p + 3] = 255;
        normalStrength = 3.2;
      } else if (id === 'nb_fuji_snow') {
        const drift = tileableFbm(u * 1.0, v * 2.0, 4, 3, 41);
        const crystal = tileableFbm(u, v, 20, 2, 53);
        const h = drift * 0.75 + crystal * 0.25;
        heightField[i] = h;
        roughField[i] = 0.52 + (1 - crystal) * 0.22;
        pixels[p] = Math.round(234 + h * 18);
        pixels[p + 1] = Math.round(239 + h * 14);
        pixels[p + 2] = Math.round(246 + h * 9);
        pixels[p + 3] = 255;
        normalStrength = 1.4;
      } else if (id === 'nb_torii_lacquer') {
        const grain = tileableFbm(u * 0.5, v * 4.0, 6, 3, 67);
        const micro = tileableFbm(u, v, 16, 2, 79);
        const h = grain * 0.8 + micro * 0.2;
        heightField[i] = h;
        roughField[i] = 0.20 + micro * 0.14;
        pixels[p] = Math.round(196 + h * 32);
        pixels[p + 1] = Math.round(32 + h * 16);
        pixels[p + 2] = Math.round(22 + h * 12);
        pixels[p + 3] = 255;
        normalStrength = 1.1;
      } else if (id === 'nb_tower_steel') {
        const panelX = Math.abs((u * 4) % 1 - 0.5) < 0.04 ? 0 : 1;
        const panelY = Math.abs((v * 4) % 1 - 0.5) < 0.04 ? 0 : 1;
        const seam = Math.min(panelX, panelY);
        const brushed = tileableFbm(u * 2, v * 0.5, 16, 2, 91);
        const h = seam * 0.7 + brushed * 0.3;
        heightField[i] = h;
        roughField[i] = 0.28 + (1 - seam) * 0.22 + brushed * 0.12;
        const vTone = Math.round(212 + brushed * 28 - (1 - seam) * 28);
        pixels[p] = vTone;
        pixels[p + 1] = vTone;
        pixels[p + 2] = vTone;
        pixels[p + 3] = 255;
        normalStrength = 1.8;
      } else if (id === 'nb_skytree_panel') {
        const gridU = Math.abs(((u * 8) % 1) - 0.5) < 0.03 ? 0 : 1;
        const gridV = Math.abs(((v * 8) % 1) - 0.5) < 0.03 ? 0 : 1;
        const seam = Math.min(gridU, gridV);
        const sheen = tileableFbm(u, v, 12, 2, 103);
        const h = seam * 0.85 + sheen * 0.15;
        heightField[i] = h;
        roughField[i] = 0.16 + (1 - seam) * 0.25 + sheen * 0.08;
        pixels[p] = Math.round(214 + h * 18);
        pixels[p + 1] = Math.round(228 + h * 16);
        pixels[p + 2] = Math.round(240 + h * 12);
        pixels[p + 3] = 255;
        normalStrength = 1.5;
      } else if (id === 'nb_urban_ground') {
        const tileU = Math.abs(((u * 6) % 1) - 0.5) < 0.035 ? 0 : 1;
        const tileV = Math.abs(((v * 6) % 1) - 0.5) < 0.035 ? 0 : 1;
        const joint = Math.min(tileU, tileV);
        const speck = tileableFbm(u, v, 20, 3, 121);
        const h = joint * 0.65 + speck * 0.35;
        heightField[i] = h;
        roughField[i] = 0.68 + (1 - joint) * 0.18 + speck * 0.1;
        pixels[p] = Math.round(68 + h * 30);
        pixels[p + 1] = Math.round(73 + h * 30);
        pixels[p + 2] = Math.round(82 + h * 32);
        pixels[p + 3] = 255;
        normalStrength = 2.0;
      } else if (id === 'nb_moss_granite') {
        const mossPatch = tileableFbm(u, v, 5, 4, 191);
        const grain = tileableFbm(u, v, 22, 3, 211);
        const h = mossPatch * 0.65 + grain * 0.35;
        heightField[i] = h;
        roughField[i] = 0.74 + (1 - h) * 0.2;
        const isMoss = mossPatch > 0.44;
        pixels[p] = Math.round(isMoss ? 48 + h * 36 : 92 + grain * 38);
        pixels[p + 1] = Math.round(isMoss ? 96 + h * 58 : 96 + grain * 36);
        pixels[p + 2] = Math.round(isMoss ? 52 + h * 24 : 98 + grain * 34);
        pixels[p + 3] = 255;
        normalStrength = 2.6;
      } else if (id === 'nb_castle_stone') {
        const row = Math.floor(v * 6);
        const shift = (row % 2) * 0.5;
        const mortarX = Math.abs((((u * 4 + shift) % 1) + 1) % 1 - 0.5) < 0.04 ? 0 : 1;
        const mortarY = Math.abs(((v * 6) % 1) - 0.5) < 0.05 ? 0 : 1;
        const block = Math.min(mortarX, mortarY);
        const chiseled = tileableFbm(u, v, 18, 3, 227);
        const h = block * 0.72 + chiseled * 0.28;
        heightField[i] = h;
        roughField[i] = 0.68 + (1 - block) * 0.24 + chiseled * 0.1;
        pixels[p] = Math.round(108 + h * 46);
        pixels[p + 1] = Math.round(106 + h * 44);
        pixels[p + 2] = Math.round(102 + h * 42);
        pixels[p + 3] = 255;
        normalStrength = 2.4;
      } else {
        // nb_unkai_cloud
        const wisp1 = tileableFbm(u, v, 4, 4, 149);
        const wisp2 = tileableFbm(u + 0.3, v + 0.2, 8, 3, 173);
        const h = wisp1 * 0.65 + wisp2 * 0.35;
        heightField[i] = h;
        roughField[i] = 0.85 + (1 - h) * 0.1;
        pixels[p] = Math.round(228 + h * 26);
        pixels[p + 1] = Math.round(234 + h * 20);
        pixels[p + 2] = Math.round(244 + h * 11);
        pixels[p + 3] = Math.round(Math.max(0, Math.min(255, (h - 0.25) * 330)));
        normalStrength = 0.8;
      }
    }
  }

  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = buildNormalAndRoughness(
    heightField,
    roughField,
    size,
    normalStrength,
    maxAnisotropy,
    repeat,
  );

  return { id, map, normalMap, roughnessMap };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 10, 18, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 18, 0.28)');
  grad.addColorStop(1, 'rgba(6, 10, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCloudPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.45, 'rgba(242, 246, 255, 0.45)');
  grad.addColorStop(1, 'rgba(235, 242, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function disposeTextureSet(set: NanoBananaTextureSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
}
