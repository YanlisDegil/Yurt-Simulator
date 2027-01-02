#!/usr/bin/env node
/**
 * NPC DURUŞ ÖNİZLEMESİ (yazılımsal rasterizer — GPU/browser YOK)
 *
 * `createNpcVisuals` ile kurulan **gerçek** three.js nesne grafiğini (kemik
 * hiyerarşisi + IK sonrası dönüşler) alır, dünya matrislerini uygulayıp
 * üçgenleri CPU'da tarar. Böylece r15'te eklenen inverse kinematics'in
 * ürettiği duruş, tarayıcı olmadan da denetlenebilir.
 *
 * Sınır: yalnız düz gölgeleme (Lambert) + z-tamponu var; three.js'in
 * gölgeleri, ton eşlemesi, normal map'i ve anti-aliasing'i **yok**. Bu yüzden
 * görüntü oyun içi görünümün birebir kanıtı değil, **duruş kanıtıdır**.
 *
 * Kullanım:
 *   node tools/preview/render-npc-pose.mjs [çıktı.png] [npcId]
 */

import { register } from 'node:module';
import { writeFileSync } from 'node:fs';

import { encodePng } from '../assets/png.mjs';

const OUT = process.argv[2] || 'docs/onizleme/npc-r15-yuruyus.png';
const NPC_ID = process.argv[3] || 'semih';

// --- three.js'i Node'da çözmek için kanca (import map'in Node karşılığı) -------
function fakeContext2d() {
  const gradient = { addColorStop() {} };
  return new Proxy(
    {},
    {
      get(target, prop) {
        if (prop === 'measureText') return () => ({ width: 10 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
        if (prop === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
        if (prop in target) return target[prop];
        return () => undefined;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      }
    }
  );
}
const fakeCanvas = () => ({ width: 1, height: 1, getContext: () => fakeContext2d() });
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : {}),
  createElementNS: () => fakeCanvas()
};

register(new URL('../../tests/support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const THREE = await import(new URL('../../vendor/three/three.module.js', import.meta.url).href);
const { buildPlan } = await import('../../src/world/plan.js');
const { createNpcSystem } = await import('../../src/game/npc-system.js');
const { createMaterials } = await import('../../src/render/materials.js');
const { createNpcVisuals } = await import('../../src/render/npc-render.js');
const { QUALITY_PROFILES } = await import('../../src/config.js');

const PANEL_W = 300;
const PANEL_H = 560;
const PPM = 230;

/** Rig'in o anki dünya uzayı üçgenlerini toplar (NPC merkezli). */
function collectTriangles(human) {
  const triangles = [];
  const origin = human.root.position.clone();
  const v = new THREE.Vector3();
  human.root.updateMatrixWorld(true);
  human.root.traverse((node) => {
    if (!node.isMesh || node.visible === false) return;
    const { geometry } = node;
    const position = geometry.attributes.position;
    const color = geometry.attributes.color;
    const index = geometry.index;
    const count = index ? index.count : position.count;
    const materialColor = node.material?.color ?? new THREE.Color(0.7, 0.7, 0.7);
    for (let i = 0; i < count; i += 3) {
      const points = [];
      for (let k = 0; k < 3; k += 1) {
        const vi = index ? index.getX(i + k) : i + k;
        v.fromBufferAttribute(position, vi).applyMatrix4(node.matrixWorld).sub(origin);
        points.push([v.x, v.y, v.z]);
      }
      const first = index ? index.getX(i) : i;
      const rgb = color
        ? [color.getX(first), color.getY(first), color.getZ(first)]
        : [materialColor.r, materialColor.g, materialColor.b];
      const [a, b, c] = points;
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const len = Math.hypot(...n) || 1;
      triangles.push({ points, normal: n.map((q) => q / len), rgb });
    }
  });
  return triangles;
}

function renderPanel(sheet, depth, triangles, { yaw, panel, ppm = PPM, centerY = 0.9, height = PANEL_H }) {
  const cx = panel * PANEL_W + PANEL_W / 2;
  const cy = height * 0.52;
  const light = [-0.45, 0.75, 0.55];
  const ll = Math.hypot(...light);
  const L = light.map((q) => q / ll);
  for (const tri of triangles) {
    const p = tri.points.map(([x, y, z]) => {
      const xr = x * Math.cos(yaw) + z * Math.sin(yaw);
      const zr = -x * Math.sin(yaw) + z * Math.cos(yaw);
      return [cx + xr * ppm, cy - (y - centerY) * ppm, zr];
    });
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(sheet.width - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const lambert = Math.abs(tri.normal[0] * L[0] + tri.normal[1] * L[1] + tri.normal[2] * L[2]);
    const shade = 0.42 + 0.72 * lambert;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((p[1][0] - px) * (p[2][1] - py) - (p[2][0] - px) * (p[1][1] - py)) / area;
        const w1 = ((p[2][0] - px) * (p[0][1] - py) - (p[0][0] - px) * (p[2][1] - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * p[0][2] + w1 * p[1][2] + w2 * p[2][2];
        const o = y * sheet.width + x;
        if (z <= depth[o]) continue; // kamera +z'de → en büyük z en yakın
        depth[o] = z;
        sheet.data[o * 3] = Math.min(255, Math.round(tri.rgb[0] * 255 * shade));
        sheet.data[o * 3 + 1] = Math.min(255, Math.round(tri.rgb[1] * 255 * shade));
        sheet.data[o * 3 + 2] = Math.min(255, Math.round(tri.rgb[2] * 255 * shade));
      }
    }
  }
}

/** Panel zemin çizgisi (y = 0) + 10/20 cm çentikleri: ayağın bastığı görülsün. */
function drawGround(sheet, panel, { ppm = PPM, centerY = 0.9, height = PANEL_H } = {}) {
  const yLine = Math.round(height * 0.52 + centerY * ppm);
  const left = panel * PANEL_W + 14;
  const right = (panel + 1) * PANEL_W - 14;
  const put = (x, y, value) => {
    if (y < 0 || y >= height || x < 0 || x >= sheet.width) return;
    const o = y * sheet.width + x;
    sheet.data[o * 3] = value;
    sheet.data[o * 3 + 1] = value + 6;
    sheet.data[o * 3 + 2] = value + 14;
  };
  for (let x = left; x < right; x += 1) put(x, yLine, 92);
  for (const cm of [10, 20]) {
    const y = Math.round(height * 0.52 + (centerY - cm / 100) * ppm);
    for (let x = left; x < left + 9; x += 1) put(x, y, 190);
  }
}

// --- Sahne --------------------------------------------------------------------
const plan = buildPlan();
const scene = new THREE.Scene();
const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
const system = createNpcSystem({ plan });
const visuals = createNpcVisuals({ scene, materials, system, quality: QUALITY_PROFILES.medium });

const walker = visuals.humans.find((entry) => entry.definition.id === NPC_ID) || visuals.humans[0];
const listener = visuals.humans.find((entry) => entry !== walker);

// Duruş fazları: temas (0) · orta basış (π/2) · itiş (π) · orta salınım (3π/2)
const PHASES = [0.85, 2.35, 3.5, 4.75];
const poses = [];
for (let i = 0; i < 600 && poses.length < PHASES.length; i += 1) {
  system.update(0.05, { clockMinutes: 6 * 60 + i * 0.05 / 60, playerPosition: { x: 0, y: 3.2, z: 6 } });
  visuals.update(0.05, { talkId: null, playerPosition: { x: 0, y: 3.2, z: 6 } });
  if (walker.state !== 'walk') continue;
  const wanted = PHASES[poses.length];
  if (Math.abs(walker.walkPhase - wanted) < 0.12) {
    poses.push({ phase: walker.walkPhase, triangles: collectTriangles(walker) });
  }
}

// Bakış: oyuncu NPC'nin yanında → kafa gövdeden bağımsız döner (IK paylaşımı).
const playerPosition = {
  x: listener.root.position.x + 1.6,
  y: listener.root.position.y,
  z: listener.root.position.z - 0.4
};
for (let i = 0; i < 60; i += 1) {
  system.update(0.05, { clockMinutes: 12 * 60, playerPosition });
  visuals.update(0.05, { talkId: null, playerPosition });
}
const lookTriangles = collectTriangles(listener);
const lookYaw = listener.joints.get('head').rotation.y;

const sheetW = PANEL_W * (poses.length + 1);
const sheet = { width: sheetW, height: PANEL_H, data: new Uint8Array(sheetW * PANEL_H * 3).fill(236) };
const depth = new Float32Array(sheetW * PANEL_H).fill(-Infinity);

poses.forEach((pose, i) => {
  renderPanel(sheet, depth, pose.triangles, { yaw: -0.35, panel: i });
  drawGround(sheet, i);
});
// Son panel: bakış — gövde ve baş ayrı döndüğü için 3/4 önden çekiyoruz.
renderPanel(sheet, depth, lookTriangles, { yaw: -0.9, panel: poses.length });
drawGround(sheet, poses.length);

const rgba = new Uint8Array(sheetW * PANEL_H * 4);
for (let i = 0; i < sheetW * PANEL_H; i += 1) {
  rgba[i * 4] = sheet.data[i * 3];
  rgba[i * 4 + 1] = sheet.data[i * 3 + 1];
  rgba[i * 4 + 2] = sheet.data[i * 3 + 2];
  rgba[i * 4 + 3] = 255;
}
writeFileSync(OUT, encodePng(sheetW, PANEL_H, rgba));

console.log(`yazıldı ${OUT}`);
console.log(`duruş fazları: ${poses.map((p) => p.phase.toFixed(2)).join(' · ')}`);
console.log(`bakış paneli: kafa yaw ${((lookYaw * 180) / Math.PI).toFixed(1)}° (gövde sabit)`);

visuals.dispose();
materials.dispose();
