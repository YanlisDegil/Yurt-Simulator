#!/usr/bin/env node
/**
 * r22 GÖRSEL KANIT — dağılım, kotlar ve kıyafetler (yazılımsal rasterizer).
 *
 * `render-npc-pose.mjs` ile aynı teknik: gerçek three.js nesne grafiği kurulur,
 * dünya matrisleri uygulanır, üçgenler CPU'da taranır. Tarayıcı/GPU yok.
 * Sınır aynı: gölge, ton eşlemesi, normal map ve anti-aliasing yok — bu görüntü
 * **oyun içi görünümün birebir kanıtı değil**, duruş/kıyafet kanıtıdır.
 *
 * Paneller (soldan sağa):
 *   1. Sefa  — hafif uzun saç (`medium`), önlük, sıvalı kol, kol saati (12:00)
 *   2. Kemal — kısa kollu tişört, kot pantolon (18:40 koridorda)
 *   3. Bülent Kaya — ceket + gözlük + kır saç (07:00 koridorda nöbette)
 *   4. Semih — **oturuyor**: etüt masasında sandalyede (19:30)
 *   5. Kemal — **yatıyor**: odasında yatakta (23:45, ışıklar kapalı)
 *
 * Kullanım:
 *   node tools/preview/render-npc-poses-r22.mjs [çıktı.png]
 */

import { register } from 'node:module';
import { writeFileSync } from 'node:fs';

import { encodePng } from '../assets/png.mjs';

const OUT = process.argv[2] || 'docs/onizleme/npc-r22-dagilim.png';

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

function collectTriangles(human, { shift = null } = {}) {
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
  if (shift) {
    for (const tri of triangles) {
      tri.points = tri.points.map(([x, y, z]) => [x + shift.x, y, z + shift.z]);
    }
  }
  return triangles;
}

/** Eksen hizalı kutu → 12 üçgen (önizleme dolgusu: sandalye/yatak). */
function boxTriangles(box, rgb) {
  const [x0, y0, z0] = box.min;
  const [x1, y1, z1] = box.max;
  const c = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]
  ];
  const faces = [
    { q: [4, 5, 6, 7], n: [0, 1, 0] },
    { q: [0, 3, 2, 1], n: [0, -1, 0] },
    { q: [0, 1, 5, 4], n: [0, 0, -1] },
    { q: [2, 3, 7, 6], n: [0, 0, 1] },
    { q: [1, 2, 6, 5], n: [1, 0, 0] },
    { q: [3, 0, 4, 7], n: [-1, 0, 0] }
  ];
  const out = [];
  for (const { q, n } of faces) {
    for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      out.push({ points: tri.map((i) => c[i]), normal: n, rgb });
    }
  }
  return out;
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
        if (z <= depth[o]) continue;
        depth[o] = z;
        sheet.data[o * 3] = Math.min(255, Math.round(tri.rgb[0] * 255 * shade));
        sheet.data[o * 3 + 1] = Math.min(255, Math.round(tri.rgb[1] * 255 * shade));
        sheet.data[o * 3 + 2] = Math.min(255, Math.round(tri.rgb[2] * 255 * shade));
      }
    }
  }
}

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
// Her panel KENDİ simülasyon örneğinde çalışır: aksi hâlde 23:45'e giden saat
// önceki panelleri de yatağa yatırırdı.
const plan = buildPlan();
const materials = createMaterials({ textureSize: 64, anisotropy: 1 });

function mount() {
  const scene = new THREE.Scene();
  const system = createNpcSystem({ plan });
  const visuals = createNpcVisuals({ scene, materials, system, quality: QUALITY_PROFILES.medium });
  return { system, visuals, byId: (id) => visuals.humans.find((entry) => entry.definition.id === id) };
}

/**
 * NPC'yi belirli bir oyun saatine kadar çalıştırır: yürür, varır, kot uygulanır.
 * `settle` saniyelik ek simülasyon → oturma/yatma geçişi tamamlanır.
 */
function poseAt(world, id, { minutes, settle = 40 }) {
  const steps = Math.ceil((settle * 60) / 0.1);
  for (let i = 0; i < steps; i += 1) {
    world.system.update(0.1, { clockMinutes: minutes, playerPosition: null });
    world.visuals.update(0.1, { talkId: null, playerPosition: null });
  }
  const human = world.byId(id);
  const snap = world.system.list().find((entry) => entry.id === id);
  return { human, snap };
}

const CHAIR = [0.42, 0.44, 0.58];
const BED = [0.66, 0.7, 0.78];

/** Koltuk/yatak dolgusu: gövdenin durduğu mobilya görünsün (kanıt kolaylığı). */
function propTriangles(snap, root) {
  if (!snap.seat) return [];
  const seat = snap.seat;
  const rx = seat.x - root.x;
  const rz = seat.z - root.z;
  const theta = seat.rotY ?? 0;
  const fx = Math.sin(theta);
  const fz = Math.cos(theta);
  const boxes = [];
  if (snap.pose === 'sit') {
    boxes.push({ min: [rx - 0.21, 0.4, rz - 0.21], max: [rx + 0.21, 0.42, rz + 0.21], rgb: CHAIR });
    for (const [ox, oz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      boxes.push({
        min: [rx + ox - 0.018, 0, rz + oz - 0.018],
        max: [rx + ox + 0.018, 0.4, rz + oz + 0.018],
        rgb: CHAIR
      });
    }
    // Sırt dayanağı: bakışın ters yönünde ince levha
    const bx = rx - fx * 0.21;
    const bz = rz - fz * 0.21;
    const hx = Math.abs(fx) * 0.03 + Math.abs(fz) * 0.21;
    const hz = Math.abs(fx) * 0.21 + Math.abs(fz) * 0.03;
    boxes.push({ min: [bx - hx, 0.42, bz - hz], max: [bx + hx, 0.92, bz + hz], rgb: CHAIR });
  } else if (snap.pose === 'lie') {
    // Şilte: yatayda yatağın uzun ekseni (gövdenin uzandığı yön)
    const hx = Math.abs(fx) * 0.48 + Math.abs(fz) * 0.95;
    const hz = Math.abs(fx) * 0.95 + Math.abs(fz) * 0.48;
    boxes.push({ min: [rx - hx, 0, rz - hz], max: [rx + hx, 0.55, rz + hz], rgb: BED });
  }
  return boxes.flatMap((box) => boxTriangles(box, box.rgb));
}

const panels = [];
const shoot = (id, minutes, yaw, centerY, settle, { ppm = PPM, shiftToSeat = false } = {}) => {
  const world = mount();
  const { human, snap } = poseAt(world, id, { minutes, settle });
  const root = human.root.position;
  const shift = shiftToSeat && snap.seat ? { x: root.x - snap.seat.x, z: root.z - snap.seat.z } : null;
  const triangles = [
    ...collectTriangles(human, { shift }),
    ...propTriangles(snap, root).map((tri) => ({
      ...tri,
      points: tri.points.map(([x, y, z]) => [shift ? x + shift.x : x, y, z + (shift ? shift.z : 0)])
    }))
  ];
  panels.push({ id, snap, triangles, yaw, centerY, ppm });
};

// 1) Sefa — hafif uzun saç + önlük (12:00, tezgâhın arkasında)
shoot('sefa', 12 * 60, -0.55, 0.95);
// 2) Kemal — kısa kollu tişört, koridorda (18:40)
shoot('kemal', 18 * 60 + 40, -0.4, 0.95);
// 3) Bülent Kaya — ceket + gözlük, koridorda nöbette (07:00)
shoot('bulent-kaya', 7 * 60, -0.35, 0.95);
// 4) Semih — OTURUYOR: etüt masasında sandalyede (19:30)
shoot('semih', 19 * 60 + 30, -0.7, 0.75, 60);
// 5) Kemal — YATIYOR: odasında yatakta (23:45)
shoot('kemal', 23 * 60 + 45, 0, 0.45, 60, { ppm: 150, shiftToSeat: true });

const sheetW = PANEL_W * panels.length;
const sheet = { width: sheetW, height: PANEL_H, data: new Uint8Array(sheetW * PANEL_H * 3).fill(236) };
const depth = new Float32Array(sheetW * PANEL_H).fill(-Infinity);

panels.forEach((panel, index) => {
  renderPanel(sheet, depth, panel.triangles, {
    yaw: panel.yaw,
    panel: index,
    centerY: panel.centerY,
    ppm: panel.ppm
  });
  drawGround(sheet, index, { ppm: panel.ppm, centerY: panel.centerY });
});

const rgba = new Uint8Array(sheetW * PANEL_H * 4);
for (let i = 0; i < sheetW * PANEL_H; i += 1) {
  rgba[i * 4] = sheet.data[i * 3];
  rgba[i * 4 + 1] = sheet.data[i * 3 + 1];
  rgba[i * 4 + 2] = sheet.data[i * 3 + 2];
  rgba[i * 4 + 3] = 255;
}
writeFileSync(OUT, encodePng(sheetW, PANEL_H, rgba));
console.log(`yazıldı ${OUT} · ${panels.length} panel`);
for (const panel of panels) {
  const snap = panel.snap;
  console.log(
    `  ${panel.id.padEnd(14)} kot=${String(snap.pose).padEnd(4)} ${snap.stationLabel || ''}` +
      `${snap.seat ? ` · koltuk y=${snap.seat.y}` : ''}`
  );
}
