#!/usr/bin/env node
/**
 * DIŞ DÜNYA 3B BLOKOUT — site verisinden yazılımsal (GPU'suz) izometrik çizim.
 *
 * Girdi : site modeli (uydu görüntüsünden türetilmiş `neighborhood.site.json`
 *         veya OSM'den üretilmiş `site.generated.js`).
 * Çıktı : PNG — binalar (gövde + çatı), yol yüzeyleri, zemin, ölçek, atıf.
 *
 * ⚠️ Bu bir OYUN EKRANI DEĞİLDİR. Tarayıcı/GPU bu ortamda yok; aynı veriden
 *    aynı geometriyi üreten bağımsız bir rasterizer. Amaç verinin gerçekten
 *    "3B kütle" olarak tutarlı olduğunu göstermek.
 *
 * Kullanım:
 *   node tools/preview/render-blockout.mjs --site data/imagery/neighborhood.site.json \
 *     --out docs/onizleme/r31-mahalle-kusbakisi.png --span 1900 --yaw 20 --pitch 32
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';

import { encodePng } from '../assets/png.mjs';
import { drawText } from './bitmap-font.mjs';

/* --------------------------------------------------------------- argümanlar */

const argv = process.argv.slice(2);
const VALUE_FLAGS = new Set(['--site', '--out', '--span', '--yaw', '--pitch', '--center-x', '--center-z', '--title']);
const flags = {};
const positional = [];
for (let i = 0; i < argv.length; i += 1) {
  const key = argv[i];
  if (VALUE_FLAGS.has(key)) { flags[key] = argv[i + 1]; i += 1; continue; }
  if (key.startsWith('--')) continue;
  positional.push(key);
}

const SITE_PATH = flags['--site'] || 'data/imagery/neighborhood.site.json';
const OUT = flags['--out'] || positional[0] || 'docs/onizleme/r31-blokout.png';
const SPAN = Number(flags['--span'] || 1800);
const YAW = (Number(flags['--yaw'] ?? 20) * Math.PI) / 180;
const PITCH = (Number(flags['--pitch'] ?? 30) * Math.PI) / 180;
const TITLE = flags['--title'] || 'DIS DUNYA 3B BLOKOUT';

const site = JSON.parse(readFileSync(resolve(SITE_PATH), 'utf8'));
const imagery = /satellite|imagery/i.test(site?.meta?.source || '') || Boolean(site?.meta?.georeference);

/* ---------------------------------------------------------------- tuvaller */

const WIDTH = 1400;
const HEIGHT = 1000;
const rgba = new Uint8Array(WIDTH * HEIGHT * 4);
for (let i = 0; i < WIDTH * HEIGHT; i += 1) {
  rgba[i * 4] = 231;
  rgba[i * 4 + 1] = 235;
  rgba[i * 4 + 2] = 238;
  rgba[i * 4 + 3] = 255;
}

const blend = (index, color) => {
  rgba[index * 4] = color[0];
  rgba[index * 4 + 1] = color[1];
  rgba[index * 4 + 2] = color[2];
  rgba[index * 4 + 3] = 255;
};

/** Kapalı dışbükey poligonu tarar (yazılım rasterizer, anti-aliasing yok). */
function fillPolygon(points, color) {
  if (points.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.ceil(minY));
  const y1 = Math.min(HEIGHT - 1, Math.floor(maxY));
  for (let y = y0; y <= y1; y += 1) {
    const xs = [];
    for (let i = 0; i < points.length; i += 1) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      if (ay === by) continue;
      const yc = y + 0.5;
      if (yc < Math.min(ay, by) || yc >= Math.max(ay, by)) continue;
      xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k]));
      const xb = Math.min(WIDTH - 1, Math.floor(xs[k + 1]));
      for (let x = xa; x <= xb; x += 1) blend(y * WIDTH + x, color);
    }
  }
}

/* ------------------------------------------------------------------ kamera */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const viewDir = norm([Math.cos(PITCH) * Math.sin(YAW), -Math.sin(PITCH), Math.cos(PITCH) * Math.cos(YAW)]);
const right = norm(cross([0, 1, 0], viewDir));
// Ekran-yukarısı kuzeye bakmalı: cross(viewDir, right) +Z'yi (güney) yukarı çevirir.
const up = norm(cross(right, viewDir));
const scale = Math.min(WIDTH, HEIGHT) / SPAN;

let centerX = Number(flags['--center-x']);
let centerZ = Number(flags['--center-z']);
if (!Number.isFinite(centerX) || !Number.isFinite(centerZ)) {
  const pts = (site.buildings || []).flatMap((b) => b.polygon || []);
  if (pts.length) {
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    centerZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  } else {
    centerX = 0;
    centerZ = 0;
  }
}
const center = [centerX, 0, centerZ];

function project(p) {
  const rel = sub(p, center);
  return {
    x: WIDTH / 2 + dot(rel, right) * scale,
    y: HEIGHT / 2 - dot(rel, up) * scale,
    depth: dot(rel, viewDir)
  };
}

/* ------------------------------------------------------------------ sahne */

const FACES = [];
const LIGHT = norm([-0.45, 0.78, 0.44]);

const FACADE = [214, 186, 158];
const FACADE_SIDE = [204, 176, 148];
const ROOF = [168, 112, 92];
const ROOF_RIDGE = [150, 96, 78];
const ASPHALT = [148, 148, 146];

function shade(color, n) {
  // İki yüzeyli aydınlatma: poligon sargı yönü veriden geliyor, güvenilmez.
  const k = 0.62 + 0.38 * Math.abs(dot(n, LIGHT));
  return [Math.round(color[0] * k), Math.round(color[1] * k), Math.round(color[2] * k)];
}

function addQuad(points, color, layer = 2) {
  const n = norm(cross(sub(points[1], points[0]), sub(points[2], points[0])));
  const projected = points.map(project);
  FACES.push({
    points: projected.map((p) => [p.x, p.y]),
    depth: projected.reduce((sum, p) => sum + p.depth, 0) / projected.length,
    color: shade(color, n),
    layer
  });
}

/** Yönlü dikdörtgenden gövde + (kiremitli ise) beşik çatı. */
function addBuilding(building, index) {
  const poly = building.polygon;
  if (!poly || poly.length < 3) return;
  const height = Number(building.height) || 9.3;
  const base = (index * 37) % 3;
  const facade = base === 0 ? FACADE : base === 1 ? FACADE_SIDE : [206, 196, 178];

  const n = poly.length;
  for (let i = 0; i < n; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    addQuad(
      [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], height, b[1]], [a[0], height, a[1]]],
      facade
    );
  }

  const gabled = building.roof === 'gabled' || building.roof === 'pitched';
  if (gabled) {
    // Sırt çizgisi uzun kenar boyunca; iki eğik yüzey.
    let best = 0;
    let bestLen = -1;
    for (let i = 0; i < n; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > bestLen) { bestLen = len; best = i; }
    }
    const a = poly[best];
    const b = poly[(best + 1) % n];
    const c = poly[(best + 2) % n];
    const d = poly[(best + 3) % n];
    const ridge = Math.min(2.4, Math.max(0.9, bestLen * 0.12));
    const m1 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
    const m2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const y = height;
    addQuad(
      [[a[0], y, a[1]], [b[0], y, b[1]], [m2[0], y + ridge, m2[1]], [m1[0], y + ridge, m1[1]]],
      ROOF
    );
    addQuad(
      [[d[0], y, d[1]], [c[0], y, c[1]], [m2[0], y + ridge, m2[1]], [m1[0], y + ridge, m1[1]]],
      ROOF_RIDGE
    );
  } else {
    addQuad(
      poly.map(([x, z]) => [x, height, z]),
      ROOF_RIDGE
    );
  }
}

function addFlatPolygon(poly, color, layer = 1) {
  if (!poly || poly.length < 3) return;
  addQuad(
    poly.map(([x, z]) => [x, 0.08, z]),
    color,
    layer
  );
}

/** Zemin: sahne kapsamını kaplayan büyük dörtgen. */
function addGround() {
  const half = SPAN * 2;
  addQuad(
    [
      [centerX - half, 0, centerZ - half],
      [centerX + half, 0, centerZ - half],
      [centerX + half, 0, centerZ + half],
      [centerX - half, 0, centerZ + half]
    ],
    [192, 198, 180],
    0
  );
}

addGround();
for (const area of site.areas || []) {
  if (area.kind === 'road') addFlatPolygon(area.polygon, ASPHALT, 1);
  else if (area.kind === 'park' || area.kind === 'grass') addFlatPolygon(area.polygon, [150, 172, 132], 1);
}
(site.buildings || []).forEach(addBuilding);

// Çizim sırası: önce katman (zemin → yol → bina), sonra uzaktan yakına.
// ⚠️ Katman şart: tek büyük zemin dörtgeni kendi merkez derinliğinde çizilirse
// ondan uzaktaki yolları örter (r31'de yakalanan hata).
FACES.sort((a, b) => a.layer - b.layer || b.depth - a.depth);
for (const face of FACES) fillPolygon(face.points, face.color);

/* ---------------------------------------------------------------- bindirme */

function rect(x0, y0, x1, y1, color) {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(HEIGHT, Math.ceil(y1)); y += 1) {
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(WIDTH, Math.ceil(x1)); x += 1) {
      blend(y * WIDTH + x, color);
    }
  }
}

const INK = [26, 26, 26];
const DIM = [92, 84, 74];
drawText(rect, TITLE, 44, 34, INK, 4);
const subtitle = imagery
  ? 'UYDU GORUNTUSUNDEN TURETILDI - YAKLASIK - OSM DEGIL'
  : 'KAYNAK: SITE VERISI';
drawText(rect, subtitle, 44, 76, [150, 78, 32], 2);
drawText(rect, `SPAN ${Math.round(SPAN)} M - YAW ${Math.round((YAW * 180) / Math.PI)} - PITCH ${Math.round((PITCH * 180) / Math.PI)}`, 44, 100, DIM, 2);

// Ölçek çubuğu
const barMeters = SPAN > 1200 ? 200 : SPAN > 600 ? 100 : 50;
const barPx = barMeters * scale;
rect(44, HEIGHT - 60, 44 + barPx, HEIGHT - 56, INK);
drawText(rect, `${barMeters} M`, 44, HEIGHT - 46, INK, 2);

// Okul çıpası (SITE.origin = x 0, z 0) görünüm içindeyse işaretle.
const anchor = project([0, 0, 0]);
if (anchor.x > 20 && anchor.x < WIDTH - 20 && anchor.y > 20 && anchor.y < HEIGHT - 20) {
  for (let a = 0; a < 360; a += 6) {
    const rad = (a * Math.PI) / 180;
    rect(anchor.x + Math.cos(rad) * 9 - 1, anchor.y + Math.sin(rad) * 9 - 1, anchor.x + Math.cos(rad) * 9 + 1, anchor.y + Math.sin(rad) * 9 + 1, [190, 30, 30]);
  }
  drawText(rect, 'OKUL CAPA (OSM 454554767)', anchor.x + 16, anchor.y - 6, [150, 30, 30], 2);
}

const counts = `BINA ${(site.buildings || []).length} - YUZEY ${(site.areas || []).length} - YUKSEKLIK VARSAYIM`;
drawText(rect, counts, WIDTH - 620, HEIGHT - 46, DIM, 2);
if (imagery) {
  drawText(rect, 'UYDU GORUNTUSU YALNIZ VEKTOR TURETIMI ICIN KULLANILDI - DOKU DEGIL', 44, HEIGHT - 26, DIM, 1);
}

mkdirSync(dirname(resolve(OUT)), { recursive: true });
writeFileSync(resolve(OUT), encodePng(WIDTH, HEIGHT, rgba));

const heights = (site.buildings || []).map((b) => Number(b.height) || 0).filter(Boolean);
const avg = heights.length ? heights.reduce((a, b) => a + b, 0) / heights.length : 0;
console.log(
  `yazıldı ${OUT} · ${WIDTH}x${HEIGHT} · bina ${(site.buildings || []).length} · yüzey ${(site.areas || []).length} · ort. yükseklik ${avg.toFixed(1)} m`
);
