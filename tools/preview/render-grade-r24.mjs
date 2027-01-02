#!/usr/bin/env node
/**
 * r24 GÖRSEL KANIT — renk derecelendirme (color grading), yazılımsal.
 *
 * Tarayıcı/GPU yok: kaynak kareler `render-scene.mjs` ile (gerçek sahne +
 * HDRI ortam ışığı) üretilir ve `docs/onizleme/renk-r24-kaynak.png` olarak
 * saklanır; ardından **oyunun kendi
 * derecelendirme matematiği** (`src/render/color-grade.js` → `gradeRgb`)
 * piksel piksel uygulanır. Yani görüntü, oyun içi shader'ın aynı adımlarını
 * (pozlama → beyaz dengesi → lift/gamma/gain → kontrast → doygunluk → vinyet
 * → grain) CPU'da çalıştırır.
 *
 * Sınır (dürüst): gerçek WebGL çıktısı değildir. ACES tone-mapping kaynak
 * görselde zaten uygulanmıştır; burada derecelendirme aşaması kanıtlanır.
 * GPU'da çalışan shader'ın aynı adımları içerdiği `tests/unit/color-grade.test.mjs`
 * ile denetlenir.
 *
 * Kullanım:
 *   node tools/preview/render-grade-r24.mjs [çıktı.png]
 */

import { readFileSync, writeFileSync } from 'node:fs';

import { decodePng, encodePng } from '../assets/png.mjs';
import { drawText, textWidth } from './bitmap-font.mjs';
import { GRADE_PRESETS, applyGradeRgba } from '../../src/render/color-grade.js';

const OUT = process.argv[2] || 'docs/onizleme/renk-r24-derecelendirme.png';
const SOURCE = process.argv[3] || 'docs/onizleme/renk-r24-kaynak.png';

/**
 * Kaynak görsel iki panelden oluşur (soldan sağa):
 *   0 — yemekhane içi (masalar, pencereler, sıcak ahşap),
 *   1 — güneybatı dış görünüm (gökyüzü, cephe, ağaçlar).
 * Paneller `render-scene.mjs` ile `views-grade-r24.json` kullanılarak üretilir.
 */
const PANEL_INDEX = 0;
const OUTDOOR_PANEL_INDEX = 1;

// Kanıt sayfası: her satır bir sahne + üç preset. Aynı presetin iç/dış
// mekândaki farkı satırlar arasında karşılaştırılabilir.
const ROWS = [
  { scene: 'interior', presets: ['notr', 'ikindi', 'gece'], caption: 'IC MEKAN / ANA 3 PRESET' },
  { scene: 'interior', presets: ['sabah', 'gunduz', 'aksam'], caption: 'IC MEKAN / KALAN 3 PRESET' },
  { scene: 'outdoor', presets: ['notr', 'ikindi', 'gece'], caption: 'DIS MEKAN / ANA 3 PRESET' },
  { scene: 'outdoor', presets: ['sabah', 'gunduz', 'aksam'], caption: 'DIS MEKAN / KALAN 3 PRESET' }
];
const presetLabels = {
  notr: 'ORIJINAL',
  sabah: 'SABAH',
  gunduz: 'GUNDUZ',
  ikindi: 'IKINDI',
  aksam: 'AKSAM',
  gece: 'GECE'
};

const source = decodePng(readFileSync(SOURCE));
const panelCount = 2;
const panelWidth = Math.floor(source.width / panelCount);
const panelHeight = source.height;

function readPanel(index) {
  const x0 = Math.max(0, Math.min(panelCount - 1, index)) * panelWidth;
  const rgba = new Uint8ClampedArray(panelWidth * panelHeight * 4);
  for (let y = 0; y < panelHeight; y += 1) {
    for (let x = 0; x < panelWidth; x += 1) {
      const src = (y * source.width + (x0 + x)) * 4;
      const dst = (y * panelWidth + x) * 4;
      rgba[dst] = source.data[src];
      rgba[dst + 1] = source.data[src + 1];
      rgba[dst + 2] = source.data[src + 2];
      rgba[dst + 3] = 255;
    }
  }
  return rgba;
}

/** Kutu (box) filtresiyle tam sayı oranında küçültme — ek bağımlılık yok. */
function downscale(rgba, width, height, factor) {
  if (factor <= 1) return { data: rgba, width, height };
  const w = Math.floor(width / factor);
  const h = Math.floor(height / factor);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < factor; sy += 1) {
        for (let sx = 0; sx < factor; sx += 1) {
          const i = ((y * factor + sy) * width + (x * factor + sx)) * 4;
          r += rgba[i];
          g += rgba[i + 1];
          b += rgba[i + 2];
        }
      }
      const count = factor * factor;
      const dst = (y * w + x) * 4;
      out[dst] = r / count;
      out[dst + 1] = g / count;
      out[dst + 2] = b / count;
      out[dst + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}

const SCALE = Math.max(1, Number(process.argv[4] || 2));
const interiorPanel = downscale(readPanel(PANEL_INDEX), panelWidth, panelHeight, SCALE);
const outdoorPanel = downscale(readPanel(OUTDOOR_PANEL_INDEX), panelWidth, panelHeight, SCALE);
const tileWidth = interiorPanel.width;
const tileHeight = interiorPanel.height;
const interior = interiorPanel.data;
const outdoor = outdoorPanel.data;

/* ------------------------------------------------------------------ tuval */

const GAP = 8;
const HEADER = 84;
const CAPTION_GAP = 16;
const LABEL = 26;
const FOOTER = 44;
const COLUMNS = 3;
const WIDTH = COLUMNS * tileWidth + (COLUMNS + 1) * GAP;
const ROW_HEIGHT = tileHeight + LABEL;
const HEIGHT = HEADER + ROWS.length * (ROW_HEIGHT + GAP + CAPTION_GAP) + FOOTER;

const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(255);
for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
// Arka plan: koyu nötr gri (görsellerin kontrastı okunsun).
for (let i = 0; i < pixels.length; i += 4) {
  pixels[i] = 34;
  pixels[i + 1] = 36;
  pixels[i + 2] = 40;
  pixels[i + 3] = 255;
}

function rect(x0, y0, x1, y1, color) {
  for (let y = Math.round(y0); y < Math.round(y1); y += 1) {
    if (y < 0 || y >= HEIGHT) continue;
    for (let x = Math.round(x0); x < Math.round(x1); x += 1) {
      if (x < 0 || x >= WIDTH) continue;
      const i = (y * WIDTH + x) * 4;
      pixels[i] = color[0];
      pixels[i + 1] = color[1];
      pixels[i + 2] = color[2];
      pixels[i + 3] = 255;
    }
  }
}

function blit(rgba, x0, y0, w, h) {
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const src = (y * w + x) * 4;
      const px = x0 + x;
      const py = y0 + y;
      if (px < 0 || py < 0 || px >= WIDTH || py >= HEIGHT) continue;
      const dst = (py * WIDTH + px) * 4;
      pixels[dst] = rgba[src];
      pixels[dst + 1] = rgba[src + 1];
      pixels[dst + 2] = rgba[src + 2];
      pixels[dst + 3] = 255;
    }
  }
}

const text = (str, x, y, color, scale = 2) => drawText(rect, str, x, y, color, scale);

/* ------------------------------------------------------------------- çizim */

text('RENK DERECELENDIRME - r24', GAP + 4, 14, [244, 242, 236], 3);
text(
  'KAYNAK: RENDER-SCENE (YEMEKHANE + DIS CEPHE) · UYGULANAN: OYUNUN KENDI GRADE MATEMATIGI',
  GAP + 4,
  54,
  [168, 172, 178],
  1
);

let y = HEADER;
for (const row of ROWS) {
  const sourcePanel = row.scene === 'outdoor' ? outdoor : interior;
  const caption = row.caption;
  text(caption, GAP + 4, y - 11, [150, 154, 160], 1);
  row.presets.forEach((name, column) => {
    const x = GAP + column * (tileWidth + GAP);
    const graded =
      name === 'notr'
        ? sourcePanel
        : applyGradeRgba(sourcePanel, tileWidth, tileHeight, GRADE_PRESETS[name]);
    blit(graded, x, y, tileWidth, tileHeight);
    rect(x - 1, y - 1, x + tileWidth + 1, y, [90, 94, 100]);
    rect(x - 1, y + tileHeight, x + tileWidth + 1, y + tileHeight + 1, [90, 94, 100]);
    rect(x - 1, y, x, y + tileHeight, [90, 94, 100]);
    rect(x + tileWidth, y, x + tileWidth + 1, y + tileHeight, [90, 94, 100]);

    const label = presetLabels[name];
    const width = textWidth(label, 1);
    text(label, x + (tileWidth - width) / 2, y + tileHeight + 8, [226, 228, 232], 1);
  });
  y += ROW_HEIGHT + GAP + CAPTION_GAP;
}

// Alt bilgi: hangi preset hangi saatte (döngü)
const footer = 'SAAT DONGUSU: 05.30-07.00 GECE→SABAH · 07.00-09.00 SABAH · 09.00-16.30 GUNDUZ · 16.30-18.00 GUNDUZ→IKINDI · 18.00-19.30 IKINDI · 19.30-22.30 AKSAM · 22.30- GECE';
text(footer, GAP + 4, HEIGHT - FOOTER + 16, [150, 154, 160], 1);

writeFileSync(OUT, encodePng(WIDTH, HEIGHT, pixels));
console.log(
  `Yazıldı: ${OUT} · ${WIDTH}×${HEIGHT} · ${COLUMNS} preset × 2 sahne · panel ${tileWidth}×${tileHeight} (kaynak ${panelWidth}×${panelHeight}, ölçek 1/${SCALE})`
);
