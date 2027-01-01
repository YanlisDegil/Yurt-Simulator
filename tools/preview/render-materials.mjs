#!/usr/bin/env node
/**
 * PBR MALZEME ÖNİZLEMESİ (CPU — GPU/tarayıcı YOK)
 *
 * Her malzeme için bir **küre** çizer: normal haritası pertürbasyonu, ORM
 * kanallarından pürüzlülük/metaliklik/AO, aydınlatma ise **oyunun kendi HDRI
 * ortam haritası** (`public/models/hdri/sky.hdr`) + yönlü ana ışık.
 *
 * Neden gerekli: proje GPU'suz ortamda geliştiriliyor; `render-scene.mjs` sahnede
 * yalnız düz renk gösterdiği için malzeme haritalarının **gerçekten** üretildiği
 * ve doğru göründüğü başka türlü kanıtlanamaz. Bu araç `surface-textures.js`
 * çıktısını (üretimde kullanılanın aynısı) doğrudan çizer.
 *
 * Model: Lambert difüz + GGX yaklaşımı tek örnek (split-sum değil), Fresnel
 * Schlick, ortam yansıması = HDRI örneklemesi (pürüzlülüğe göre sabit yumuşatma).
 * ACES ton eşlemesi yok → parlaklık oyunla birebir değil, **harita kanıtı**.
 *
 * Kullanım:
 *   node tools/preview/render-materials.mjs [çıktı.png]
 */

import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { encodePng } from '../assets/png.mjs';

register(new URL('../../tests/support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const { HDRLoader } = await import('../../vendor/three/addons/loaders/HDRLoader.js');
const { createEnvSampler } = await import('./env-map.mjs');
const { SURFACE_ASSIGNMENT, PBR_CATALOG } = await import('../../src/render/material-catalog.js');
const { buildSurfaceMaps, SURFACE_IDS } = await import('../../src/render/surface-textures.js');

const MAPS_MODE = process.argv.includes('--maps');
const OUT = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || (MAPS_MODE
  ? 'docs/onizleme/pbr-r18-haritalar.png'
  : 'docs/onizleme/pbr-r18-malzemeler.png');
const MAP_SIZE = 128; // orta profil (textureSize 256 → harita 128)
const CELL = 180;
const COLS = 5;

// --- HDRI (oyunun ortam haritası) -------------------------------------------
const buffer = readFileSync(new URL('../../public/models/hdri/sky.hdr', import.meta.url));
const hdr = new HDRLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
const env = createEnvSampler({ ...hdr, channels: 4 });

/** Yön → HDRI radyansı (pürüzlülüğe göre kabaca yumuşatılmış). */
function envRadiance(dir, roughness) {
  const taps = roughness > 0.55 ? 5 : roughness > 0.25 ? 3 : 1;
  if (taps === 1) return env.sample(dir[0], dir[1], dir[2]);
  // Basit koni örnekleme: yumuşatma için komşu yönler.
  const spread = 0.15 + roughness * 0.9;
  const basis = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = [
    dir[1] * basis[2] - dir[2] * basis[1],
    dir[2] * basis[0] - dir[0] * basis[2],
    dir[0] * basis[1] - dir[1] * basis[0]
  ];
  const tl = Math.hypot(...t) || 1;
  const tangent = [t[0] / tl, t[1] / tl, t[2] / tl];
  const bitangent = [
    dir[1] * tangent[2] - dir[2] * tangent[1],
    dir[2] * tangent[0] - dir[0] * tangent[2],
    dir[0] * tangent[1] - dir[1] * tangent[0]
  ];
  const rnd = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  let r = 0, g = 0, b = 0;
  for (const [u, v] of rnd) {
    const d = [
      dir[0] + (tangent[0] * u + bitangent[0] * v) * spread,
      dir[1] + (tangent[1] * u + bitangent[1] * v) * spread,
      dir[2] + (tangent[2] * u + bitangent[2] * v) * spread
    ];
    const c = env.sample(d[0], d[1], d[2]);
    r += c[0]; g += c[1]; b += c[2];
  }
  return [r / rnd.length, g / rnd.length, b / rnd.length];
}

// --- malzeme listesi ---------------------------------------------------------
const CELLS = Object.entries(SURFACE_ASSIGNMENT)
  .filter(([, spec]) => spec.surface)
  .map(([key, spec]) => {
    const catalog = PBR_CATALOG[key] || {};
    const mapSet = buildSurfaceMaps(spec.surface, MAP_SIZE);
    return {
      key,
      surface: spec.surface,
      normalScale: spec.normalScale ?? 0.6,
      envMapIntensity: spec.envMapIntensity ?? 0.9,
      // Albedo: katalogdan ya da yüzeyin kendi notundan; sRGB→doğrusal.
      albedo: sRGBToLinear(catalog.color ?? 0xb0a89a),
      roughness: catalog.roughness ?? 0.85,
      metalness: catalog.metalness ?? 0,
      maps: mapSet
    };
  });

function sRGBToLinear(hex) {
  const srgb = [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff].map((v) => v / 255);
  return srgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}

// Albedo dokusu olmayan malzemeler için düz renk kullanılır (renk zaten katalogda).
console.log('yüzeyler:', SURFACE_IDS.join(', '));
console.log('hücreler:', CELLS.length);

// --- `--maps`: ham harita sayfası (normal üstte, ORM altta) -------------------
if (MAPS_MODE) {
  const ids = SURFACE_IDS;
  const S = 128;
  const sheetW = S * ids.length;
  const sheetH = S * 2;
  const sheet = new Uint8Array(sheetW * sheetH * 4).fill(255);
  ids.forEach((id, col) => {
    const { normal, orm } = buildSurfaceMaps(id, S);
    for (let y = 0; y < S; y += 1) {
      for (let x = 0; x < S; x += 1) {
        const src = (y * S + x) * 4;
        let dst = (y * sheetW + col * S + x) * 4;
        for (let c = 0; c < 4; c += 1) sheet[dst + c] = normal.data[src + c];
        dst = ((y + S) * sheetW + col * S + x) * 4;
        for (let c = 0; c < 4; c += 1) sheet[dst + c] = orm.data[src + c];
      }
    }
  });
  writeFileSync(OUT, encodePng(sheetW, sheetH, sheet));
  console.log(`yazıldı ${OUT} — ${sheetW}×${sheetH} (üst: normal, alt: ORM)`);
  console.log('sıra:', ids.join(', '));
  process.exit(0);
}

// --- çizim ------------------------------------------------------------------
const rows = Math.ceil(CELLS.length / COLS);
const W = COLS * CELL;
const H = rows * CELL;
const rgba = new Uint8Array(W * H * 4);
// Arka plan: koyu nötr (malzeme okunsun)
for (let i = 0; i < W * H; i += 1) {
  const g = 26 + ((i % W) / W) * 10;
  rgba[i * 4] = g; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = g + 2; rgba[i * 4 + 3] = 255;
}

const LIGHT = normalize([0.45, 0.72, 0.52]); // sahne güneşi yönü (17,24,12)
const LIGHT_COLOR = [1.0, 0.94, 0.85];
const LIGHT_INTENSITY = 2.1;

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Yüzey normalini haritadan örnekle (teğet uzayı → dünya uzayı). */
function perturbe(normal, tangent, bitangent, map, u, v, scale) {
  const w = map.width;
  const x = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
  const y = Math.min(w - 1, Math.max(0, Math.floor(v * w)));
  const o = (y * w + x) * 4;
  const nx = (map.data[o] / 255) * 2 - 1;
  const ny = (map.data[o + 1] / 255) * 2 - 1;
  const nz = (map.data[o + 2] / 255) * 2 - 1;
  const n = [
    normal[0] + (tangent[0] * nx + bitangent[0] * ny) * scale,
    normal[1] + (tangent[1] * nx + bitangent[1] * ny) * scale,
    normal[2] + (tangent[2] * nx + bitangent[2] * ny) * scale
  ];
  return normalize(n);
}
function sampleChannel(map, channel, u, v) {
  const w = map.width;
  const x = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
  const y = Math.min(w - 1, Math.max(0, Math.floor(v * w)));
  return map.data[(y * w + x) * 4 + channel] / 255;
}

/**
 * Bir piksel için gölgeleme. `sample()` kürenin kendi UV'siyle doku okur; kutup
 * bölgesinde doku aşırı küçüldüğü için çağıran taraf **süper örnekleme** yapar
 * (yoksa moiré bantları malzeme hatası sanılır).
 */
function shadeSample(cell, x, y, radius) {
  const { albedo, maps, normalScale, roughness: baseRough, metalness: baseMetal, envMapIntensity } = cell;
  const r2 = (x * x + y * y) / (radius * radius);
  if (r2 > 1) return null;
  const nz = Math.sqrt(1 - r2);
  let normal = normalize([x / radius, -y / radius, nz]);
  // KÜP İZDÜŞÜMÜ: küre UV'sinin kutup tekilliği malzeme hatası gibi görünüyordu
  // (kutupta doku 1 piksele sıkışıyor). Baskın eksene göre izdüşüm → tekillik yok.
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  const dominant = ax > ay && ax > az ? 0 : ay > az ? 1 : 2;
  const REPEAT = 1.6; // doku tekrarı (duvarlarda `repeat` 2.5'in küresel karşılığı)
  let u;
  let v;
  let tangent;
  let bitangent;
  if (dominant === 1) {
    u = normal[0] * 0.5 + 0.5; v = normal[2] * 0.5 + 0.5;
    tangent = [1, 0, 0]; bitangent = [0, 0, 1];
  } else if (dominant === 0) {
    u = normal[2] * 0.5 + 0.5; v = normal[1] * 0.5 + 0.5;
    tangent = [0, 0, 1]; bitangent = [0, 1, 0];
  } else {
    u = normal[0] * 0.5 + 0.5; v = normal[1] * 0.5 + 0.5;
    tangent = [1, 0, 0]; bitangent = [0, 1, 0];
  }
  u *= REPEAT;
  v *= REPEAT;
  normal = perturbe(normal, tangent, bitangent, maps.normal, u, v, normalScale * 0.6);

  const ao = sampleChannel(maps.orm, 0, u, v);
  const rough = Math.min(1, baseRough * sampleChannel(maps.orm, 1, u, v));
  const metal = Math.min(1, baseMetal * sampleChannel(maps.orm, 2, u, v));
  const view = [0, 0, 1];

  const ndl = Math.max(0, dot(normal, LIGHT));
  const diffuse = [0, 1, 2].map((c) => (albedo[c] * (1 - metal) * ndl * LIGHT_INTENSITY * LIGHT_COLOR[c]) / Math.PI);

  const half = normalize([LIGHT[0] + view[0], LIGHT[1] + view[1], LIGHT[2] + view[2]]);
  const ndh = Math.max(0, dot(normal, half));
  const ndv = Math.max(0.001, dot(normal, view));
  const alpha = rough * rough;
  const d = (alpha * alpha) / (Math.PI * (ndh * ndh * (alpha * alpha - 1) + 1) ** 2);
  const specTint = metal > 0.5 ? albedo : [0.04, 0.04, 0.04];
  const fresnel = [0, 1, 2].map((c) => specTint[c] + (1 - specTint[c]) * (1 - ndv) ** 5);
  const spec = [0, 1, 2].map((c) => (fresnel[c] * d * ndl * LIGHT_INTENSITY * LIGHT_COLOR[c]) / (4 * ndv * Math.max(0.001, ndl)));

  const reflect = normalize([2 * ndv * normal[0] - view[0], 2 * ndv * normal[1] - view[1], 2 * ndv * normal[2] - view[2]]);
  const refl = envRadiance(reflect, rough);
  const skyAmb = envRadiance([normal[0], Math.max(0.08, normal[1]), normal[2]], 1);
  const specEnv = [0, 1, 2].map((c) => refl[c] * (metal > 0.5 ? albedo[c] : fresnel[c]) * envMapIntensity * (1 - rough * 0.7));
  const diffEnv = [0, 1, 2].map((c) => (albedo[c] * (1 - metal) * skyAmb[c] * envMapIntensity * ao * 0.75) / Math.PI);
  return [0, 1, 2].map((c) => diffuse[c] + spec[c] + specEnv[c] + diffEnv[c]);
}

const tone = (val) => Math.round(255 * Math.min(1, Math.pow(val / (1 + val), 1 / 2.2)));
const SS = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]; // döndürülmüş ızgara

function renderSphere(cell, cx, cy, radius) {
  for (let py = 0; py < radius * 2; py += 1) {
    for (let px = 0; px < radius * 2; px += 1) {
      let r = 0, g = 0, b = 0, hits = 0;
      for (const [ox, oy] of SS) {
        const x = px - radius + 0.5 + ox;
        const y = py - radius + 0.5 + oy;
        const c = shadeSample(cell, x, y, radius);
        if (!c) continue;
        r += c[0]; g += c[1]; b += c[2]; hits += 1;
      }
      if (!hits) continue;
      const outX = cx + px;
      const outY = cy + py;
      if (outX < 0 || outX >= W || outY < 0 || outY >= H) continue;
      const o = (outY * W + outX) * 4;
      rgba[o] = tone(r / hits);
      rgba[o + 1] = tone(g / hits);
      rgba[o + 2] = tone(b / hits);
      rgba[o + 3] = 255;
    }
  }
}

const radius = Math.round(CELL * 0.42);
CELLS.forEach((cell, index) => {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  renderSphere(cell, col * CELL + CELL / 2, row * CELL + CELL / 2, radius);
});

writeFileSync(OUT, encodePng(W, H, rgba));
console.log(`yazıldı ${OUT} — ${W}×${H} · ${CELLS.length} malzeme`);
console.log('sıra:', CELLS.map((c) => `${c.key}(${c.surface})`).join(', '));
