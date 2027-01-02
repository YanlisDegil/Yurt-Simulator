#!/usr/bin/env node
/**
 * HDRI ORTAM HARİTASI ÖNİZLEMESİ (CPU — GPU/tarayıcı YOK)
 *
 * `public/models/hdri/sky.hdr` dosyasını **Three.js'in gördüğü gibi** (eşlenik
 * küre eşlemesi + `flipY`) örnekleyip düz panorama olarak yazar. Amaç:
 *   • dosyanın gerçekten çözüldüğünü (RGBE/RLE) ve **baş aşağı olmadığını** göstermek,
 *   • `ENVIRONMENT.hdri.rotationDeg` ile hizalanan güneşin yerini işaretlemek,
 *   • yatay çizgiyi (ufuk) çizmek.
 *
 * Sınır: PMREM ön filtresi yok; bu görüntü **varlık + yön kanıtıdır**, oyun içi
 * ışıklandırmanın birebir kanıtı değil (docs/known-gaps.md r17 notu).
 *
 * Kullanım:
 *   node tools/preview/render-env.mjs [çıktı.png]
 */

import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { encodePng } from '../assets/png.mjs';

register(new URL('../../tests/support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});

const THREE = await import('../../vendor/three/three.module.js');
const { HDRLoader } = await import('../../vendor/three/addons/loaders/HDRLoader.js');
const { createEnvSampler } = await import('./env-map.mjs');
const { ENVIRONMENT } = await import('../../src/config.js');
const { hdriRotationRadians } = await import('../../src/render/environment.js');

const OUT = process.argv[2] || 'docs/onizleme/hdri-r17-ortam.png';
const W = 1024;
const H = 512;

const buffer = readFileSync(new URL('../../public/models/hdri/sky.hdr', import.meta.url));
const texture = new HDRLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
const env = createEnvSampler({ ...texture, channels: 4 });
// Sahne güneşi (src/render/scene.js) ile aynı yön; `rotationDeg` ile hizalanır.
const sun = new THREE.Vector3(17, 24, 12).normalize().applyEuler(new THREE.Euler(0, hdriRotationRadians(), 0));
const sunAz = Math.atan2(sun.z, sun.x);
const sunEl = Math.asin(sun.y);

// Reinhard + gamma: HDR aralığı (güneş ≈ 6300) ekranda okunur olsun.
const tone = (v) => Math.round(255 * Math.min(1, Math.pow((v * 0.35) / (1 + v * 0.35), 1 / 2.2)));
const pixel = (az, el) => env.sample(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));

const rgba = new Uint8Array(W * H * 4).fill(255);
for (let y = 0; y < H; y += 1) {
  const el = (0.5 - (y + 0.5) / H) * Math.PI;
  for (let x = 0; x < W; x += 1) {
    const az = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
    const c = pixel(az, el);
    const o = (y * W + x) * 4;
    rgba[o] = tone(c[0]);
    rgba[o + 1] = tone(c[1]);
    rgba[o + 2] = tone(c[2]);
  }
}

// --- işaretler: ufuk (beyaz kesikli) + güneş halkası (turuncu) ---------------
for (let x = 0; x < W; x += 1) {
  if ((x % 16) >= 9) continue;
  const y = Math.round(H / 2);
  const o = (y * W + x) * 4;
  rgba[o] = 255; rgba[o + 1] = 255; rgba[o + 2] = 255;
}
const sunX = Math.round(((sunAz + Math.PI) / (Math.PI * 2)) * W);
const sunY = Math.round((0.5 - sunEl / Math.PI) * H);
const ring = 14;
for (let a = 0; a < 360; a += 2) {
  const rad = (a * Math.PI) / 180;
  const x = Math.round(sunX + Math.cos(rad) * ring);
  const y = Math.round(sunY + Math.sin(rad) * ring * 0.9);
  if (x < 0 || x >= W || y < 0 || y >= H) continue;
  const o = (y * W + x) * 4;
  rgba[o] = 255; rgba[o + 1] = 120; rgba[o + 2] = 30;
}

writeFileSync(OUT, encodePng(W, H, rgba));
console.log(`yazıldı ${OUT} — ${W}×${H}`);
console.log(`güneş: azimut ${((sunAz * 180) / Math.PI).toFixed(1)}°, yükseklik ${((sunEl * 180) / Math.PI).toFixed(1)}° (rotationDeg ${ENVIRONMENT.hdri.rotationDeg})`);
