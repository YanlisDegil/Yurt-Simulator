#!/usr/bin/env node
/**
 * EXR → Radiance `.hdr` (RGBE) DÖNÜŞTÜRÜCÜ — HDRI varlık hattı (r17).
 *
 * Neden var: Poly Haven HDRI'ları `@pmndrs/assets` paketinde **base64 gömülü EXR**
 * olarak gelir; tarayıcıya EXR çözücü (EXRLoader + fflate, ~300 KB) göndermek
 * istemedik. Derleme zamanında 512×256 EXR → 256×128 RGBE `.hdr` (97 KB) hâline
 * getirilir; tarayıcıda yalnız `HDRLoader` (vendor) çalışır.
 *
 * İki tuzak bu araçta elle çözülür:
 *   1. **Half-float**: EXR yarım float döner; RGBE paylaşımlı üs kuralı uygulanır.
 *   2. **Satır sırası**: `EXRLoader` `flipY: false`, `HDRLoader` `flipY: true`
 *      kullanır. Bu yüzden satırlar **ters** yazılır; aksi hâlde gökyüzü baş aşağı
 *      gelir (denetim: `tools/preview/render-env.mjs` + tests/unit/environment.test.mjs).
 *
 * Kullanım:
 *   node tools/assets/hdri-from-exr.mjs girdi.exr public/models/hdri/sky.hdr [--scale 0.5]
 *   THREE_EXR_LOADER=/yol/EXRLoader.js node tools/assets/hdri-from-exr.mjs ...
 *
 * `EXRLoader` depoda tutulmaz (yalnız bu araç için gerekir). `three` paketinden:
 *   npm pack three@0.188.0 && tar -xzf three-0.188.0.tgz
 *   # package/examples/jsm/loaders/EXRLoader.js + package/examples/jsm/libs/fflate.module.js
 *   # ikisini kardeş dizinlere koy: loaders/EXRLoader.js, libs/fflate.module.js
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('kullanım: node tools/assets/hdri-from-exr.mjs girdi.exr çıktı.hdr [--scale 0.5]');
  process.exit(1);
}
const [input, output] = args;
const scaleIndex = args.indexOf('--scale');
const scale = scaleIndex >= 0 ? Number(args[scaleIndex + 1]) : 0.5;
if (!(scale > 0 && scale <= 1)) {
  console.error('--scale 0 < s ≤ 1 olmalı');
  process.exit(1);
}

// `three` çıplak import'u Node'da kanca ile çözülür — EXRLoader'dan ÖNCE kayıt şart.
const { register } = await import('node:module');
register(new URL('../../tests/support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});
const THREE = await import('../../vendor/three/three.module.js');

const loaderPath = process.env.THREE_EXR_LOADER || path.resolve('vendor/three/addons/loaders/EXRLoader.js');
let EXRLoader;
try {
  ({ EXRLoader } = await import(path.isAbsolute(loaderPath) ? loaderPath : path.resolve(loaderPath)));
} catch (error) {
  console.error(`EXRLoader bulunamadı (${loaderPath}). THREE_EXR_LOADER ile yol verin.`);
  console.error(String(error?.message || error));
  process.exit(1);
}

// --- EXR oku ----------------------------------------------------------------
const buffer = readFileSync(input);
const texture = new EXRLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
const { width: srcW, height: srcH } = texture;
const half = texture.type === THREE.HalfFloatType
  ? new Uint16Array(texture.data.buffer, texture.data.byteOffset, texture.data.length)
  : null;
const read = texture.type === THREE.HalfFloatType
  ? (i) => halfToFloat(half[i])
  : (i) => texture.data[i];

function halfToFloat(h) {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * 2 ** -14 * (f / 1024);
  if (e === 0x1f) return f ? NaN : (s ? -Infinity : Infinity);
  return (s ? -1 : 1) * 2 ** (e - 15) * (1 + f / 1024);
}

function toRgbe(r, g, b) {
  const peak = Math.max(r, g, b);
  if (peak < 1e-32) return [0, 0, 0, 0];
  const exponent = Math.ceil(Math.log2(peak));
  const factor = 2 ** -exponent * 256;
  return [
    Math.min(255, Math.floor(r * factor)),
    Math.min(255, Math.floor(g * factor)),
    Math.min(255, Math.floor(b * factor)),
    exponent + 128
  ];
}

// --- kutu örnekleme + satır ters çevirme ------------------------------------
const outW = Math.round(srcW * scale);
const outH = Math.round(srcH * scale);
const channels = [0, 1, 2, 3].map(() => new Uint8Array(outW * outH));
for (let y = 0; y < outH; y += 1) {
  // TERS: çıktı satırı y ← kaynak satır (outH-1-y) bloğu (HDRLoader flipY: true).
  const sy0 = Math.floor((outH - 1 - y) / scale);
  const sy1 = Math.max(sy0 + 1, Math.floor((outH - y) / scale));
  for (let x = 0; x < outW; x += 1) {
    const sx0 = Math.floor(x / scale);
    const sx1 = Math.max(sx0 + 1, Math.floor((x + 1) / scale));
    let r = 0, g = 0, b = 0, n = 0;
    for (let sy = sy0; sy < sy1; sy += 1) {
      for (let sx = sx0; sx < sx1; sx += 1) {
        const s = (sy * srcW + sx) * 4;
        r += read(s); g += read(s + 1); b += read(s + 2); n += 1;
      }
    }
    const px = toRgbe(r / n, g / n, b / n);
    const o = y * outW + x;
    for (let c = 0; c < 4; c += 1) channels[c][o] = px[c];
  }
}

// --- Radiance RLE yaz -------------------------------------------------------
function rleScanline(channel, offset, width) {
  const out = [];
  let i = 0;
  while (i < width) {
    let run = 1;
    while (i + run < width && run < 127 && channel[offset + i + run] === channel[offset + i]) run += 1;
    if (run >= 4) {
      out.push(128 + run, channel[offset + i]);
      i += run;
      continue;
    }
    const start = i;
    let count = 0;
    while (i < width && count < 128) {
      let r = 1;
      while (i + r < width && r < 5 && channel[offset + i + r] === channel[offset + i]) r += 1;
      if (r >= 4 && count > 0) break;
      i += 1;
      count += 1;
    }
    out.push(count);
    for (let k = 0; k < count; k += 1) out.push(channel[offset + start + k]);
  }
  return out;
}

const chunks = [
  Buffer.from(
    '#?RADIANCE\n# Yurt Simulator — CC0 HDRI (Poly Haven, @pmndrs/assets üzerinden)\nFORMAT=32-bit_rle_rgbe\n\n',
    'ascii'
  ),
  Buffer.from(`-Y ${outH} +X ${outW}\n`, 'ascii')
];
for (let y = 0; y < outH; y += 1) {
  chunks.push(Buffer.from([2, 2, (outW >> 8) & 0xff, outW & 0xff]));
  // Kanal sırası: R, G, B, E (paylaşımlı üs) — tarayıcı tarafı bunu bekler.
  for (let c = 0; c < 4; c += 1) chunks.push(Buffer.from(rleScanline(channels[c], y * outW, outW)));
}
const data = Buffer.concat(chunks);
writeFileSync(output, data);

console.log(`${input} → ${output}`);
console.log(`  ${srcW}×${srcH} EXR → ${outW}×${outH} RGBE · ${(data.length / 1024).toFixed(0)} KB`);
console.log('  satırlar ters yazıldı (HDRLoader flipY: true)');
