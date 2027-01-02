/**
 * KİT NESNELERİ — Tur C, ilk 10 nesne.
 *
 * Her üretici, `src/world/furniture.js` ile aynı çağrı sözleşmesini kullanır
 * (`item => { parts }`) ama parçalar kutuyla sınırlı değildir: konik bacak,
 * küre abajur, eğimli sırt, yaprak, kitap sırtı gibi şekiller üretir.
 * Parçalar `src/world/kit-geometry.js` tarafından tek, vertex-renkli geometriye
 * birleştirilir ve nesne başına **tek InstancedMesh** ile çizilir.
 *
 * Amaç denetim TD-04 / YS-04-07: GLB varlık hattının ilk gerçek ürünleri.
 * `tools/assets/build-kit.mjs` aynı parça listesini GLB'ye yazar; Blender
 * eşleniği `tools/blender/build_kit.py` içindedir.
 */

function seed(value) {
  let h = 2166136261 >>> 0;
  const text = String(value);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function rng(seedValue) {
  let state = seed(seedValue) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const box = (mat, c, s, rot = null) => ({ shape: 'box', mat, c, s, rot });
const cyl = (mat, c, r, h, rot = null, rTop = null) => ({ shape: 'cyl', mat, c, r, h, rot, ...(rTop === null ? {} : { rTop }) });
const sphere = (mat, c, r, squash = 1) => ({ shape: 'sphere', mat, c, r, squash });

/** Konik/koni bacak: alt ve üst yarıçapı farklı silindir. */
const taperedLeg = (mat, c, rBottom, rTop, h) => cyl(mat, c, rBottom, h, null, rTop);

const BOOK_COLORS = ['accent', 'fabricBlue', 'rug', 'paper', 'wood', 'mirror', 'plant', 'trim'];

/** 1 — Sandalye: konik ahşap bacaklar, kavisli sırt çıtaları, minder. */
function chair(item) {
  const w = Math.min(item.w || 0.5, 0.62);
  const d = Math.min(item.d || 0.5, 0.62);
  const h = item.h || 0.95;
  const seatY = h * 0.46;
  const parts = [];
  const legInset = 0.06;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(taperedLeg('woodDark', [sx * (w / 2 - legInset), seatY / 2, sz * (d / 2 - legInset)], 0.016, 0.024, seatY));
    }
    // Sırt dikmeleri (arka taraf hafif geriye yatık)
    parts.push(cyl('woodDark', [sx * (w / 2 - legInset), seatY + (h - seatY) * 0.5, -d / 2 + legInset], 0.017, h - seatY, [-0.06, 0, 0], 0.014));
  }
  parts.push(box('wood', [0, seatY, 0], [w - 0.02, 0.035, d - 0.02]));
  parts.push(box('fabricBlue', [0, seatY + 0.035, 0.005], [w - 0.08, 0.045, d - 0.09]));
  // Sırt çıtaları: üç kademe, hafif dönük
  for (const [i, y] of [0.52, 0.68, 0.84].entries()) {
    parts.push(box(i === 1 ? 'wood' : 'woodDark', [0, h * y, -d / 2 + 0.045 - i * 0.006], [w - 0.1, 0.055, 0.028], [-0.08 - i * 0.01, 0, 0]));
  }
  // Kayış/çivi detayı: yan çıtalar
  for (const sx of [-1, 1]) {
    parts.push(box('woodDark', [sx * (w / 2 - 0.045), seatY - 0.06, 0], [0.028, 0.05, d - 0.12]));
  }
  return { parts };
}

/** 2 — Öğrenci masası: tabla, çekmece, kulp, kablo deliği, arka panel. */
function desk(item) {
  const w = item.w || 1.2;
  const d = item.d || 0.62;
  const h = item.h || 0.78;
  const topY = h - 0.03;
  const parts = [
    box('wood', [0, topY, 0], [w, 0.04, d]),
    box('woodDark', [0, topY - 0.05, 0], [w - 0.06, 0.06, d - 0.06])
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(taperedLeg('metal', [sx * (w / 2 - 0.07), (topY - 0.08) / 2, sz * (d / 2 - 0.06)], 0.02, 0.026, topY - 0.08));
    }
  }
  // Arka panel (gözlük/ayak koruması)
  parts.push(box('woodDark', [0, 0.42, -d / 2 + 0.05], [w - 0.16, 0.34, 0.02]));
  // Çekmece
  const drawerW = Math.min(0.52, w * 0.5);
  parts.push(box('wood', [w * 0.05, topY - 0.14, d * 0.12], [drawerW, 0.16, d * 0.62]));
  parts.push(box('woodDark', [w * 0.05, topY - 0.14, d * 0.12 + d * 0.31], [drawerW - 0.06, 0.12, 0.015]));
  parts.push(cyl('metal', [w * 0.05, topY - 0.14, d * 0.12 + d * 0.34], 0.012, drawerW * 0.5, [0, 0, Math.PI / 2]));
  // Kablo deliği + kablo
  parts.push(cyl('black', [-w * 0.3, topY + 0.005, d * 0.22], 0.035, 0.012));
  parts.push(cyl('black', [-w * 0.3, topY - 0.16, d * 0.24], 0.008, 0.3));
  // Raf (masa altı)
  parts.push(box('wood', [w * 0.28, 0.2, -d * 0.16], [w * 0.36, 0.025, d * 0.5]));
  return { parts };
}

/** 3 — Ranza: dikmeler, iki kat yatak, merdiven, korkuluk. */
function bunk(item) {
  const w = item.w || 2.0;
  const d = item.d || 1.08;
  const h = item.h || 1.58;
  const parts = [];
  const postR = 0.032;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(cyl('metal', [sx * (w / 2 - 0.05), h / 2, sz * (d / 2 - 0.05)], postR, h));
      parts.push(cyl('black', [sx * (w / 2 - 0.05), 0.02, sz * (d / 2 - 0.05)], postR * 1.6, 0.03));
    }
  }
  // Yatak çerçeveleri
  for (const y of [0.42, h - 0.36]) {
    for (const sz of [-1, 1]) {
      parts.push(box('metal', [0, y, sz * (d / 2 - 0.05)], [w - 0.08, 0.07, 0.05]));
    }
    for (const sx of [-1, 1]) {
      parts.push(box('metal', [sx * (w / 2 - 0.05), y, 0], [0.05, 0.07, d - 0.1]));
    }
    // Yatak: somya + şilte + yastık
    parts.push(box('woodDark', [0, y + 0.055, 0], [w - 0.12, 0.03, d - 0.14]));
    parts.push(box('fabric', [0, y + 0.14, 0], [w - 0.14, 0.14, d - 0.16]));
    parts.push(box('paper', [w / 2 - 0.32, y + 0.235, 0], [0.34, 0.08, d - 0.3], [0, 0, 0.02]));
    parts.push(box('fabricBlue', [w / 2 - 0.3, y + 0.19, 0], [w * 0.26, 0.035, d - 0.14]));
  }
  // Korkuluk (üst kat)
  parts.push(box('metal', [0, h - 0.18, d / 2 - 0.05], [w - 0.1, 0.04, 0.04]));
  for (const sx of [-0.5, 0, 0.5]) {
    parts.push(cyl('metal', [sx * (w - 0.2), h - 0.28, d / 2 - 0.05], 0.012, 0.2));
  }
  // Merdiven (sağ uç): iki yan ray + 4 basamak
  for (const sz of [-1, 1]) {
    parts.push(cyl('metal', [w / 2 - 0.02, h / 2, sz * (d / 2 - 0.2)], 0.016, h));
  }
  for (let i = 0; i < 4; i += 1) {
    parts.push(cyl('metal', [w / 2 - 0.02, 0.32 + i * 0.3, 0], 0.014, d - 0.4, [Math.PI / 2, 0, 0]));
  }
  return { parts };
}

/** 4 — Dolap: gövde, iki kapak, kulplar, ayna, süpürgelik. */
function wardrobe(item) {
  const w = item.w || 1.3;
  const d = item.d || 0.6;
  const h = item.h || 2.0;
  const parts = [
    box('woodDark', [0, h / 2, 0], [w, h, d]),
    box('black', [0, 0.045, 0], [w - 0.06, 0.09, d - 0.06]),
    box('woodDark', [0, h - 0.02, 0], [w + 0.02, 0.04, d + 0.02])
  ];
  // Kapaklar ön yüzde
  for (const sx of [-1, 1]) {
    parts.push(box('wood', [sx * w * 0.24, h * 0.52, d / 2 + 0.008], [w * 0.46, h * 0.9, 0.028]));
    parts.push(cyl('metal', [sx * 0.035, h * 0.52, d / 2 + 0.03], 0.011, 0.11));
  }
  // Sol kapakta ayna, sağda havalandırma delikleri
  parts.push(box('mirror', [-w * 0.24, h * 0.62, d / 2 + 0.022], [w * 0.3, h * 0.42, 0.01]));
  for (let i = 0; i < 4; i += 1) {
    parts.push(box('black', [w * 0.24, h * (0.68 + i * 0.045), d / 2 + 0.026], [w * 0.26, 0.018, 0.01]));
  }
  return { parts };
}

/** 5 — Yemek masası: ahşap tabla, örtü, konik bacaklar, deste. */
function table(item) {
  const w = item.w || 1.7;
  const d = item.d || 0.95;
  const h = item.h || 0.78;
  const topY = h - 0.025;
  const parts = [
    box('wood', [0, topY, 0], [w, 0.05, d]),
    box('woodDark', [0, topY - 0.06, 0], [w - 0.12, 0.07, d - 0.12]),
    box('fabric', [0, topY + 0.035, 0], [w - 0.12, 0.012, d - 0.12])
  ];
  // Örtünün sarkan kenarları
  for (const sz of [-1, 1]) {
    parts.push(box('fabric', [0, topY - 0.08, sz * (d / 2 - 0.05)], [w - 0.12, 0.22, 0.012]));
  }
  for (const sx of [-1, 1]) {
    parts.push(box('fabric', [sx * (w / 2 - 0.05), topY - 0.08, 0], [0.012, 0.22, d - 0.12]));
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(taperedLeg('wood', [sx * (w / 2 - 0.13), (topY - 0.1) / 2, sz * (d / 2 - 0.11)], 0.026, 0.042, topY - 0.1));
    }
  }
  // Orta destek + ayak bağı
  parts.push(box('wood', [0, 0.22, 0], [0.09, 0.09, d - 0.24]));
  parts.push(box('wood', [0, 0.12, 0], [w - 0.3, 0.05, 0.05]));
  return { parts };
}

/** 6 — Kitaplık: gövde, 5 raf, deterministik kitap sırtları. */
function bookshelf(item) {
  const w = item.w || 1.3;
  const d = item.d || 0.34;
  const h = item.h || 1.9;
  const parts = [
    box('woodDark', [0, h / 2, 0], [w, h, 0.02]),
    box('wood', [0, h - 0.02, 0], [w, 0.04, d]),
    box('wood', [0, 0.02, 0], [w, 0.04, d])
  ];
  for (const sx of [-1, 1]) {
    parts.push(box('wood', [sx * (w / 2 - 0.02), h / 2, 0], [0.04, h, d]));
  }
  const shelves = 5;
  const random = rng(`books:${w.toFixed(2)}:${h.toFixed(2)}`);
  for (let s = 0; s < shelves; s += 1) {
    const y = 0.12 + s * ((h - 0.2) / shelves);
    parts.push(box('wood', [0, y, 0], [w - 0.06, 0.03, d - 0.02]));
    if (s === shelves - 1) continue;
    // Kitap sırtları: genişlik/yükseklik/eğim değişir
    let x = -w / 2 + 0.08;
    const limit = w / 2 - 0.08;
    let index = 0;
    while (x < limit - 0.04) {
      const bw = 0.035 + random() * 0.035;
      const bh = 0.2 + random() * 0.09;
      if (x + bw > limit) break;
      const color = BOOK_COLORS[Math.floor(random() * BOOK_COLORS.length)];
      parts.push(box(color, [x + bw / 2, y + 0.015 + bh / 2, 0.01], [bw, bh, d * 0.7], [0, 0, random() > 0.88 ? 0.12 : 0]));
      x += bw + 0.004;
      index += 1;
      if (index > 26) break;
    }
  }
  return { parts };
}

/** 7 — Çöp kovası: gövde, kapak, pedal, iç torba kenarı. */
function bin(item) {
  const r = Math.min(item.w || 0.34, 0.4) / 2;
  const h = item.h || 0.62;
  const parts = [
    cyl('metal', [0, h * 0.46, 0], r, h * 0.92),
    cyl('black', [0, h * 0.92, 0], r * 1.04, 0.035),
    cyl('black', [0, h * 0.035, 0], r * 0.98, 0.05),
    cyl('paper', [0, h * 0.86, 0], r * 0.86, 0.02),
    box('metal', [-r * 0.2, 0.03, r * 0.98], [0.1, 0.02, 0.07])
  ];
  for (let i = 0; i < 3; i += 1) {
    parts.push(cyl('black', [0, h * (0.3 + i * 0.2), 0], r * 1.005, 0.008));
  }
  return { parts };
}

/** 8 — Saksı bitkisi: seramik saksı, toprak, gövdeler, yapraklar. */
function plant(item) {
  const w = item.w || 0.8;
  const h = item.h || 1.5;
  const potR = Math.min(w, 0.5) * 0.32;
  const potH = Math.min(0.36, h * 0.28);
  const parts = [
    cyl('ceramic', [0, potH / 2, 0], potR * 0.82, potH, null, potR),
    cyl('ceramic', [0, potH - 0.01, 0], potR * 1.02, 0.045),
    cyl('soil', [0, potH - 0.02, 0], potR * 0.92, 0.02)
  ];
  const random = rng(`plant:${w.toFixed(2)}:${h.toFixed(2)}`);
  const stems = 5;
  for (let i = 0; i < stems; i += 1) {
    const angle = (i / stems) * Math.PI * 2 + random() * 0.5;
    const lean = 0.12 + random() * 0.16;
    const stemH = (h - potH) * (0.72 + random() * 0.26);
    const baseX = Math.cos(angle) * potR * 0.35;
    const baseZ = Math.sin(angle) * potR * 0.35;
    parts.push(cyl('plant', [baseX, potH + stemH / 2, baseZ], 0.014, stemH, [lean * Math.sin(angle), 0, -lean * Math.cos(angle)]));
    const leafY = potH + stemH * 0.92;
    const leafX = baseX + Math.sin(angle) * stemH * lean * 0.6;
    const leafZ = baseZ + Math.cos(angle) * stemH * lean * 0.6;
    // Yaprak: yassı küre + ince sap
    parts.push(sphere('plant', [leafX, leafY, leafZ], 0.105 + random() * 0.045, 1.3));
    parts.push(box('plant', [leafX * 0.6, potH + stemH * 0.55, leafZ * 0.8], [0.2, 0.012, 0.08], [0, angle, 0.12]));
  }
  // Üstte toplanan yaprak kümesi
  parts.push(sphere('plant', [0, potH + (h - potH) * 0.8, 0], Math.min(0.18, w * 0.26), 0.9));
  return { parts };
}

/** 9 — Koridor bankı: ahşap çıtalar, metal ayaklar, ayak bağı. */
function bench(item) {
  const w = item.w || 1.8;
  const d = item.d || 0.45;
  const h = item.h || 0.48;
  const parts = [];
  for (let i = 0; i < 3; i += 1) {
    parts.push(box('wood', [0, h - 0.02, (i - 1) * (d * 0.3)], [w, 0.045, d * 0.26]));
  }
  parts.push(box('woodDark', [0, h - 0.06, 0], [w - 0.08, 0.04, d * 0.9]));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(box('metal', [sx * (w / 2 - 0.12), (h - 0.06) / 2, sz * (d / 2 - 0.06)], [0.05, h - 0.06, 0.05]));
    }
    parts.push(box('metal', [sx * (w / 2 - 0.12), 0.14, 0], [0.04, 0.03, d - 0.12]));
  }
  parts.push(box('metal', [0, 0.1, 0], [w - 0.3, 0.03, 0.03]));
  return { parts };
}

/** 10 — Su sebili: gövde, damacana, musluklar, damlalık, gösterge. */
function waterDispenser(item) {
  const w = item.w || 0.4;
  const d = item.d || 0.4;
  const h = item.h || 1.05;
  const bodyH = h * 0.78;
  const parts = [
    box('paper', [0, bodyH / 2, 0], [w, bodyH, d]),
    box('black', [0, bodyH + 0.02, 0], [w * 0.96, 0.035, d * 0.96]),
    box('metal', [0, bodyH * 0.42, d / 2 + 0.01], [w * 0.7, bodyH * 0.5, 0.02])
  ];
  // Damacana
  const tankCenter = Math.min(bodyH + 0.1, h - 0.15);
  parts.push(cyl('glass', [0, tankCenter, 0], w * 0.32, 0.26));
  parts.push(cyl('glass', [0, bodyH + 0.03, 0], w * 0.16, 0.07));
  // Musluklar + damlalık
  for (const [sx, mat] of [[-1, 'accent'], [1, 'fabricBlue']]) {
    parts.push(box('metal', [sx * w * 0.16, bodyH * 0.62, d / 2 + 0.02], [0.035, 0.035, 0.07]));
    parts.push(box(mat, [sx * w * 0.16, bodyH * 0.62 + 0.03, d / 2 + 0.03], [0.05, 0.02, 0.02]));
  }
  parts.push(box('metal', [0, bodyH * 0.44, d / 2 + 0.02], [w * 0.6, 0.015, 0.06]));
  // Göstergeler
  parts.push(box('lightPanel', [0, bodyH * 0.82, d / 2 + 0.005], [0.02, 0.02, 0.01], null));
  parts.push(box('lightPanel', [-w * 0.2, bodyH * 0.82, d / 2 + 0.005], [0.03, 0.012, 0.01]));
  return { parts };
}


/** 11 — Çamaşır makinesi: gövde, yükleme kapağı, tuş takımı, hortum. */
function washer(item) {
  const w = item.w || 0.62;
  const d = item.d || 0.62;
  const h = item.h || 0.88;
  const parts = [
    box('paper', [0, h / 2, 0], [w, h, d]),
    box('black', [0, h + 0.015, 0], [w - 0.02, 0.03, d - 0.02]),
    box('metal', [0, 0.06, 0], [w - 0.04, 0.08, d - 0.04])
  ];
  // Yükleme kapağı (öne bakan cam + çerçeve)
  parts.push(cyl('metal', [0, h * 0.44, d / 2 + 0.005], w * 0.26, 0.03, [Math.PI / 2, 0, 0]));
  parts.push(cyl('glass', [0, h * 0.44, d / 2 + 0.022], w * 0.19, 0.02, [Math.PI / 2, 0, 0]));
  // Tuş takımı + gösterge
  parts.push(box('black', [w * 0.18, h * 0.86, d / 2 + 0.006], [w * 0.32, 0.08, 0.012]));
  parts.push(box('lightPanel', [-w * 0.22, h * 0.86, d / 2 + 0.008], [0.06, 0.02, 0.008]));
  // Deterjan çekmecesi
  parts.push(box('metal', [-w * 0.2, h - 0.03, d / 2 + 0.004], [w * 0.28, 0.05, 0.01]));
  // Tahliye hortumu (arkada)
  parts.push(cyl('black', [w * 0.3, h * 0.4, -d / 2 - 0.02], 0.022, h * 0.6));
  return { parts };
}

/** 12 — Kurutmalık: iki yan direk, askı telleri ve çamaşırlar. */
function dryingRack(item) {
  const w = item.w || 1.4;
  const d = item.d || 0.6;
  const h = item.h || 1.6;
  const parts = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(cyl('metal', [sx * (w / 2 - 0.04), h / 2, sz * (d / 2 - 0.04)], 0.018, h));
    }
  }
  // Askı telleri: üç kademe
  const rnd = rng(`rack-${w}-${h}`);
  for (const [i, y] of [h * 0.42, h * 0.62, h * 0.82].entries()) {
    for (const sz of [-1, 1]) {
      parts.push(cyl('metal', [0, y, sz * (d / 2 - 0.04)], 0.012, w - 0.1, [0, 0, Math.PI / 2]));
    }
    // Asılı çamaşır: renkli bezler
    const count = 2 + (i % 2);
    for (let k = 0; k < count; k += 1) {
      const x = -w / 2 + 0.18 + ((w - 0.36) / Math.max(1, count - 1)) * k;
      const palette = ['fabricBlue', 'paper', 'rug', 'accent'];
      parts.push(box(palette[Math.floor(rnd() * palette.length)], [x, y - 0.16, 0], [0.26, 0.3, 0.012]));
    }
  }
  // Alt sepet (katlanmış çamaşır)
  parts.push(box('fabricBlue', [0, 0.12, 0], [w * 0.5, 0.22, d * 0.5]));
  return { parts };
}

export const KIT_BUILDERS = Object.freeze({
  chair,
  desk,
  bunk,
  wardrobe,
  table,
  bookshelf,
  bin,
  plant,
  bench,
  waterDispenser,
  washer,
  dryingRack
});

export const KIT_TYPES = Object.freeze(Object.keys(KIT_BUILDERS));

/** Ölçüm/test yardımcıları. */
export function buildKitParts(item) {
  const builder = KIT_BUILDERS[item?.type];
  if (!builder) return null;
  return builder(item);
}

export function hasKitModel(type) {
  return Object.prototype.hasOwnProperty.call(KIT_BUILDERS, type);
}
