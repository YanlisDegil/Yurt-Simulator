#!/usr/bin/env node
/**
 * SAHNE ÖNİZLEMESİ (yazılımsal rasterizer — GPU/tarayıcı YOK)
 *
 * `buildScene` + `createDoors` ile kurulan **gerçek** sahneyi (instancing,
 * CC0 GLB varlıkları, kapı kanatları) alır; dünya matrislerini uygulayıp
 * üçgenleri CPU'da tarar. r16'da varlık değişiminin görsel denetimi bu araçla
 * yapıldı.
 *
 * Sınır: düz Lambert gölgeleme + z-tamponu. Gölge, ton eşlemesi, normal map,
 * şeffaflık ve anti-aliasing **yok** — bu yüzden görüntü oyun içi görünümün
 * birebir kanıtı değil, **yerleşim/ölçü kanıtıdır**.
 *
 * Kullanım:
 *   node tools/preview/render-scene.mjs çıktı.png görüşler.json [--no-assets]
 *
 * görüşler.json: { "doors": {"kapı-id": 0.5}, "panels": [{ "eye": [x,y,z], "target": [x,y,z], "fov": 70 }] }
 *
 * Not: üçgenler tek seferde toplanır (hız için); bu yüzden kapı durumu TÜM
 * panellerde ortaktır ve ilk toplamadan önce uygulanır.
 */

import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { encodePng } from '../assets/png.mjs';

function fakeContext2d() {
  const gradient = { addColorStop() {} };
  return new Proxy({}, { get(t, p) {
    if (p === 'measureText') return () => ({ width: 10 });
    if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => gradient;
    if (p === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
    if (p in t) return t[p];
    return () => undefined;
  }, set(t, p, v) { t[p] = v; return true; } });
}
function fakeCanvas() { return { width: 1, height: 1, getContext: () => fakeContext2d() }; }
globalThis.document = { createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : {}), createElementNS: () => fakeCanvas() };

register(new URL('../../tests/support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const THREE = await import('../../vendor/three/three.module.js');
const { buildPlan } = await import('../../src/world/plan.js');
const { assembleWorld } = await import('../../src/world/assemble.js');
const { createMaterials } = await import('../../src/render/materials.js');
const { buildScene } = await import('../../src/render/scene.js');
const { createDoors } = await import('../../src/interaction/doors.js');
const { createAssetLibrary } = await import('../../src/render/assets.js');
const { QUALITY_PROFILES } = await import('../../src/config.js');

const OUT = process.argv[2] || 'docs/onizleme/sahne-onizleme.png';
const VIEWS_FILE = process.argv[3];
const NO_ASSETS = process.argv.includes('--no-assets');
const VIEW_FILE_DATA = VIEWS_FILE ? JSON.parse(readFileSync(VIEWS_FILE, 'utf8')) : null;
const VIEW_SPECS = Array.isArray(VIEW_FILE_DATA) ? VIEW_FILE_DATA : VIEW_FILE_DATA?.panels || [];
const DOOR_STATE = Array.isArray(VIEW_FILE_DATA) ? {} : VIEW_FILE_DATA?.doors || {};
if (!VIEW_SPECS.length) {
  console.error('görüş listesi gerekli: node tools/preview/render-scene.mjs çıktı.png görüşler.json');
  process.exit(1);
}

const plan = buildPlan();
const world = assembleWorld(plan, {});
const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
const scene = new THREE.Scene();

const assets = NO_ASSETS ? null : createAssetLibrary({
  fetchImpl: async (url) => {
    // Node'da `fetch` file:// okumaz; dosyadan okuyup GLTFLoader'a veriyoruz.
    const buffer = readFileSync(new URL(`../../public/models/${url.replace('./models/', '')}`, import.meta.url));
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  },
  onError: (id, error) => console.log('ASSET-ERR', id, error.message)
});
if (assets) await assets.load();
console.log('asset stats', JSON.stringify(assets?.stats()));

const api = buildScene(world, { materials, quality: QUALITY_PROFILES.medium, scene, assets });
const doors = createDoors({ plan, scene, materials, physics: { setDynamicBox() {} }, assets });
// Üçgenler toplanmadan ÖNCE uygulanır (toplanan geometri kapı açısını taşır).
for (const [id, ratio] of Object.entries(DOOR_STATE)) {
  if (!doors.setOpen(id, ratio)) console.warn(`kapı yok: ${id}`);
}
console.log('scene assets', JSON.stringify(api.assets), 'doors', doors.doors.length);

// --- toplama -----------------------------------------------------------------
const tris = [];
const v = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const tmpColor = new THREE.Color();
function pushGeometry(geometry, matrix, color, emissive = false) {
  const pos = geometry.attributes.position;
  const col = geometry.attributes.color;
  const idx = geometry.index;
  const count = idx ? idx.count : pos.count;
  for (let i = 0; i < count; i += 3) {
    const pts = [];
    for (let k = 0; k < 3; k += 1) {
      const vi = idx ? idx.getX(i + k) : i + k;
      v.fromBufferAttribute(pos, vi).applyMatrix4(matrix);
      pts.push([v.x, v.y, v.z]);
    }
    let rgb = color;
    if (col) {
      const ci = idx ? idx.getX(i) : i;
      rgb = [col.getX(ci) * color[0], col.getY(ci) * color[1], col.getZ(ci) * color[2]];
    }
    tris.push({ p: pts, rgb, emissive });
  }
}

scene.updateMatrixWorld(true);
scene.traverse((node) => {
  if (!node.isMesh || node.visible === false) return;
  if (node.isInstancedMesh) {
    for (let i = 0; i < node.count; i += 1) {
      node.getMatrixAt(i, m4);
      const world = new THREE.Matrix4().multiplyMatrices(node.matrixWorld, m4);
      let base = [node.material.color?.r ?? 0.7, node.material.color?.g ?? 0.7, node.material.color?.b ?? 0.7];
      if (node.instanceColor) {
        tmpColor.fromBufferAttribute(node.instanceColor, i);
        base = [tmpColor.r, tmpColor.g, tmpColor.b];
      }
      const transparent = node.material.transparent;
      pushGeometry(node.geometry, world, base, false);
      if (transparent) tris.slice(-1 * 0).length;
    }
  } else {
    const base = [node.material.color?.r ?? 0.7, node.material.color?.g ?? 0.7, node.material.color?.b ?? 0.7];
    pushGeometry(node.geometry, node.matrixWorld, base, Boolean(node.material.isMeshBasicMaterial));
  }
});
console.log('üçgen', tris.length);

// --- kamera + raster ---------------------------------------------------------
function render({ eye, target, fov = 62, width = 900, height = 600 }) {
  const img = new Uint8Array(width * height * 3).fill(232);
  const depth = new Float32Array(width * height).fill(Infinity);
  const eyeV = new THREE.Vector3(...eye);
  const targetV = new THREE.Vector3(...target);
  const forward = targetV.clone().sub(eyeV).normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward);
  const f = 1 / Math.tan((fov * Math.PI) / 180 / 2);
  const project = (p) => {
    const rel = new THREE.Vector3(p[0] - eyeV.x, p[1] - eyeV.y, p[2] - eyeV.z);
    const zc = rel.dot(forward);
    if (zc < 0.05) return null;
    const xc = rel.dot(right);
    const yc = rel.dot(up);
    return [width / 2 + (xc / zc) * f * (height / 2), height / 2 - (yc / zc) * f * (height / 2), zc];
  };
  const light = new THREE.Vector3(-0.4, 0.8, 0.45).normalize();
  for (const tri of tris) {
    const p = tri.p.map(project);
    if (p.some((q) => q === null)) continue;
    const [a, b, c] = tri.p;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(...n) || 1;
    const nd = Math.abs((n[0] * light.x + n[1] * light.y + n[2] * light.z) / len);
    const shade = tri.emissive ? 1 : 0.45 + 0.65 * nd;
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    if (maxX < minX || maxY < minY) continue;
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((p[1][0] - px) * (p[2][1] - py) - (p[2][0] - px) * (p[1][1] - py)) / area;
        const w1 = ((p[2][0] - px) * (p[0][1] - py) - (p[0][0] - px) * (p[2][1] - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = 1 / (w0 / p[0][2] + w1 / p[1][2] + w2 / p[2][2]);
        const o = y * width + x;
        if (z >= depth[o]) continue;
        depth[o] = z;
        img[o * 3] = Math.min(255, Math.round(tri.rgb[0] * 255 * shade));
        img[o * 3 + 1] = Math.min(255, Math.round(tri.rgb[1] * 255 * shade));
        img[o * 3 + 2] = Math.min(255, Math.round(tri.rgb[2] * 255 * shade));
      }
    }
  }
  return { img, width, height };
}

const width = 900;
const height = 600;
const panels = VIEW_SPECS.map((view) => render({ ...view, width, height }));
const sheetW = width * panels.length;
const rgba = new Uint8Array(sheetW * height * 4).fill(255);
panels.forEach((panel, i) => {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * 3;
      const dst = (y * sheetW + i * width + x) * 4;
      rgba[dst] = panel.img[src];
      rgba[dst + 1] = panel.img[src + 1];
      rgba[dst + 2] = panel.img[src + 2];
      rgba[dst + 3] = 255;
    }
  }
});
writeFileSync(OUT, encodePng(sheetW, height, rgba));
console.log('yazıldı', OUT, panels.length, 'panel');
materials.dispose();
api.dispose?.();
