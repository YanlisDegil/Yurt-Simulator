/**
 * MOBİLYA ÜRETİCİ — deklaratif yerleşimden görsel parçalar ve collider'lar.
 *
 * Her mobilya öğesi kendi ayak izini (w × d), yüksekliğini ve dönüşünü bildirir.
 * Görsel parçalar ve çarpışma kutusu AYNI öğeden üretilir; böylece "görünen
 * koltuk" ile "çarpışan koltuk" birbirinden kopmaz.
 *
 * Koordinatlar öğe yerelindedir: +X sağ, +Y yukarı, +Z öne. Öğe merkezi (0, 0, 0)
 * ve zemin y=0'dır.
 */

import { seededRandom } from '../core/math.js';

/**
 * Kitap dizisi gibi değişken sayıda parça üreten süslemeler, modül düzeyindeki
 * paylaşılan üreteci kullanırsa iki montaj aynı süreçte farklı sayıda parça üretir
 * (testlerde determinizm kaybı). Bu yüzden her öğe kendi tohumundan üretir.
 */
function itemRandom(item) {
  let hash = 2166136261;
  const key = `${item.type}:${item.id}`;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return seededRandom(hash);
}

function b(mat, c, s, options = {}) {
  return {
    kind: 'box',
    mat,
    c,
    s,
    rot: options.rot || null,
    shadow: options.shadow || 'both',
    solid: false
  };
}

function cyl(mat, c, r, h, options = {}) {
  return {
    kind: 'cyl',
    mat,
    c,
    r,
    h,
    rot: options.rot || null,
    shadow: options.shadow || 'both',
    solid: false
  };
}

function chairParts(mat = 'wood', fabric = 'fabric') {
  const parts = [];
  const legY = 0.22;
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
    parts.push(b(mat, [x, legY, z], [0.045, 0.44, 0.045]));
  }
  parts.push(b(mat, [0, 0.45, 0], [0.46, 0.05, 0.46]));
  parts.push(b(fabric, [0, 0.475, 0], [0.42, 0.02, 0.42]));
  parts.push(b(mat, [0, 0.72, -0.205], [0.46, 0.5, 0.05]));
  parts.push(b(fabric, [0, 0.73, -0.178], [0.38, 0.42, 0.02]));
  return parts;
}

const BUILDERS = {
  chair(item) {
    return { parts: chairParts(item.opts?.mat || 'wood') };
  },

  stool(item) {
    const parts = [b('wood', [0, 0.44, 0], [0.38, 0.05, 0.38])];
    for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) {
      parts.push(b('metal', [x, 0.21, z], [0.03, 0.43, 0.03]));
    }
    return { parts };
  },

  /**
   * Ev tipi yemek masası: ahşap tabla + kuşak, ahşap ayaklar, masa örtüsü,
   * orta sehpa (vazo + çiçek) ve alt raf. Yemekhanede kantin görünümü yerine
   * normal ev masası hissi verir.
   */
  table(item) {
    const { w, d } = item;
    const legInset = 0.1;
    const parts = [
      b('wood', [0, 0.735, 0], [w, 0.05, d]),
      b('woodDark', [0, 0.695, 0], [w - 0.12, 0.07, d - 0.12]),
      // örtü (tablanın 2 cm üstünde)
      b('fabric', [0, 0.766, 0], [w - 0.05, 0.014, d - 0.05]),
      // orta süs: vazo + çiçek
      cyl('ceramic', [0, 0.83, 0], 0.055, 0.14),
      b('plant', [0, 0.93, 0], [0.13, 0.11, 0.13]),
      // tuzluk / peçetelik
      b('paper', [w * 0.28, 0.79, 0], [0.09, 0.03, 0.09])
    ];
    for (const [x, z] of [
      [-w / 2 + legInset, -d / 2 + legInset],
      [w / 2 - legInset, -d / 2 + legInset],
      [-w / 2 + legInset, d / 2 - legInset],
      [w / 2 - legInset, d / 2 - legInset]
    ]) {
      parts.push(b('woodDark', [x, 0.36, z], [0.07, 0.71, 0.07]));
    }
    // ayakları birbirine bağlayan alt kuşaklar
    parts.push(b('woodDark', [0, 0.16, -d / 2 + legInset], [w - 2 * legInset, 0.04, 0.04]));
    parts.push(b('woodDark', [0, 0.16, d / 2 - legInset], [w - 2 * legInset, 0.04, 0.04]));
    parts.push(b('woodDark', [0, 0.5, 0], [w - 2 * legInset, 0.03, 0.03]));
    return { parts };
  },

  desk(item) {
    const { w, d } = item;
    const parts = [
      b('wood', [0, 0.74, 0], [w, 0.045, d]),
      b('woodDark', [0, 0.505, d / 2 - 0.08], [w - 0.06, 0.42, 0.05]),
      b('metal', [0, 0.26, d / 2 - 0.14], [w - 0.16, 0.02, 0.02])
    ];
    for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) {
      parts.push(b('woodDark', [x, 0.36, 0], [0.05, 0.71, d - 0.06]));
    }
    // Üstte birkaç kitap ve kalem
    parts.push(b('paper', [-w * 0.18, 0.775, -0.02], [0.24, 0.012, 0.32], { rot: [0, 0.12, 0] }));
    parts.push(b('accent', [w * 0.2, 0.775, 0.05], [0.22, 0.03, 0.16], { rot: [0, -0.2, 0] }));
    return { parts };
  },

  bunk(item) {
    const { w, d, h } = item;
    const parts = [];
    const post = 0.06;
    for (const x of [-w / 2 + post / 2, w / 2 - post / 2]) {
      for (const z of [-d / 2 + post / 2, d / 2 - post / 2]) {
        parts.push(b('woodDark', [x, h / 2, z], [post, h, post]));
      }
    }
    for (const y of [0.38, 1.18]) {
      parts.push(b('wood', [0, y, 0], [w - 0.06, 0.08, d - 0.06]));
      parts.push(b('fabric', [0, y + 0.1, 0], [w - 0.16, 0.13, d - 0.16]));
      parts.push(b('paper', [0, y + 0.18, d / 2 - 0.36], [w - 0.4, 0.07, 0.3], { shadow: 'receive' }));
    }
    for (const y of [0.95, 1.55]) {
      parts.push(b('wood', [0, y, -d / 2 + post / 2], [w, 0.06, 0.04]));
    }
    parts.push(b('wood', [w / 2 - 0.02, 0.78, 0], [0.03, 0.82, d - 0.1]));
    // Merdiven
    const ladderX = w / 2 - 0.16;
    parts.push(b('metal', [ladderX, 0.58, -d / 2 + 0.12], [0.03, 1.16, 0.03]));
    parts.push(b('metal', [ladderX, 0.58, -d / 2 + 0.42], [0.03, 1.16, 0.03]));
    for (const y of [0.26, 0.62, 0.98]) {
      parts.push(b('metal', [ladderX, y, -d / 2 + 0.27], [0.025, 0.025, 0.3]));
    }
    return { parts };
  },

  wardrobe(item) {
    const { w, d, h } = item;
    const parts = [
      b('wood', [0, h / 2, 0], [w, h, d]),
      b('woodDark', [0, 0.05, 0], [w, 0.08, d + 0.02]),
      b('woodDark', [-w / 4, h * 0.52, d / 2 + 0.005], [w / 2 - 0.03, h * 0.9, 0.02]),
      b('woodDark', [w / 4, h * 0.52, d / 2 + 0.005], [w / 2 - 0.03, h * 0.9, 0.02]),
      b('metal', [-0.04, h * 0.55, d / 2 + 0.025], [0.025, 0.16, 0.025]),
      b('metal', [0.04, h * 0.55, d / 2 + 0.025], [0.025, 0.16, 0.025])
    ];
    return { parts };
  },

  shelf(item) {
    const { w, d, h } = item;
    const rand = itemRandom(item);
    const parts = [
      b('woodDark', [-w / 2 + 0.02, h / 2, 0], [0.04, h, d]),
      b('woodDark', [w / 2 - 0.02, (h - 0.06) / 2, 0], [0.04, h - 0.06, d]),
      b('woodDark', [0, h / 2, -d / 2 + 0.015], [w, h, 0.03])
    ];
    const levels = Math.max(3, Math.round(h / 0.4));
    for (let i = 0; i < levels; i += 1) {
      const y = 0.06 + (h - 0.12) * (i / (levels - 1));
      parts.push(b('wood', [0, y, 0], [w - 0.06, 0.035, d - 0.02]));
      if (i < levels - 1) {
        let cursor = -w / 2 + 0.08;
        while (cursor < w / 2 - 0.16) {
          const width = 0.05 + rand() * 0.055;
          const height = 0.18 + rand() * 0.09;
          const palette = ['accent', 'fabricBlue', 'paper', 'plant', 'woodDark'];
          parts.push(
            b(palette[Math.floor(rand() * palette.length)], [cursor + width / 2, y + 0.02 + height / 2, 0.01], [width, height, d - 0.08])
          );
          cursor += width + 0.012;
        }
      }
    }
    return { parts };
  },

  bookshelf(item) {
    return BUILDERS.shelf(item);
  },

  locker(item) {
    const { w, d, h } = item;
    const parts = [
      b('metal', [0, h / 2, 0], [w, h, d]),
      b('woodDark', [0, 0.05, 0], [w, 0.08, d + 0.01]),
      b('metal', [0, h * 0.5, d / 2 + 0.006], [w - 0.06, h - 0.2, 0.012]),
      b('black', [-w / 4, h * 0.5, d / 2 + 0.02], [0.02, 0.12, 0.02]),
      b('black', [w / 4, h * 0.5, d / 2 + 0.02], [0.02, 0.12, 0.02])
    ];
    const vents = Math.floor(h / 0.32);
    for (let i = 0; i < vents; i += 1) {
      parts.push(b('black', [0, 0.22 + i * 0.32, d / 2 + 0.014], [w - 0.16, 0.015, 0.008], { shadow: 'none' }));
    }
    return { parts };
  },

  sink(item) {
    const { w } = item;
    const parts = [
      b('ceramic', [0, 0.82, 0], [w, 0.16, 0.45]),
      b('ceramic', [0, 0.9, -0.02], [w - 0.12, 0.04, 0.3], { shadow: 'receive' }),
      cyl('metal', [0, 0.95, -0.14], 0.022, 0.2),
      b('metal', [0, 1.04, -0.08], [0.035, 0.03, 0.14]),
      cyl('ceramic', [0, 0.42, 0.02], 0.09, 0.66)
    ];
    parts.push(b('metal', [0, 0.63, 0.14], [0.028, 0.14, 0.028]));
    return { parts };
  },

  mirror(item) {
    const { w, h } = item;
    return {
      parts: [
        b('trim', [0, h / 2, -0.015], [w, h, 0.03]),
        b('mirror', [0, h / 2, 0.005], [w - 0.06, h - 0.06, 0.012])
      ]
    };
  },

  /**
   * ALATURKA (Türk tipi) TUVALET — r25.
   *
   * Kullanıcı kuralı: ıslak hacimlerde **klozet yok**. Klozet modelini yalnızca
   * yeniden adlandırmak yasak olduğu için burada gerçekten farklı bir geometri
   * üretilir: zemine gömülü seramik tekne, iki yanda ayak basma kaburgaları,
   * alçak arka yükselti ve arka duvarda sifon borusu. Oturak, kapak ve rezervuar
   * kutusu YOKTUR; bu yüzden batı tipi klozetle karıştırılamaz.
   *
   * Yerel eksen: +Z öne (kullanan kişinin baktığı yön), arka yükselti -Z'de.
   */
  squatToilet(item) {
    const w = item.w || 0.6;
    const d = item.d || 0.66;
    const halfW = w / 2;
    const parts = [
      // Tekne çukuru (gölgede kalan iç yüzey) — zemin plakasının altında kalır.
      b('black', [0, 0.026, d * 0.08], [w * 0.62, 0.012, d * 0.36], { shadow: 'none' }),
      // Çukuru çevreleyen seramik çerçeve: ön, arka, iki yan.
      b('ceramic', [0, 0.05, d * 0.34], [w, 0.1, d * 0.16]),
      b('ceramic', [0, 0.05, -d * 0.16], [w, 0.1, d * 0.16]),
      b('ceramic', [-halfW + w * 0.08, 0.05, d * 0.08], [w * 0.16, 0.1, d * 0.4]),
      b('ceramic', [halfW - w * 0.08, 0.05, d * 0.08], [w * 0.16, 0.1, d * 0.4]),
      // Arka yükselti: sifon girişinin olduğu eğimli sırt (oturak değil).
      b('ceramic', [0, 0.1, -d * 0.38], [w, 0.2, d * 0.16]),
      // Ayak basma kaburgaları (iki yanda, teknenin üstünde).
      b('tile', [-halfW + w * 0.075, 0.106, d * 0.08], [w * 0.11, 0.012, d * 0.34], { shadow: 'none' }),
      b('tile', [halfW - w * 0.075, 0.106, d * 0.08], [w * 0.11, 0.012, d * 0.34], { shadow: 'none' })
    ];
    // Sifon borusu + vana: arka duvara doğru, zeminden yükselir.
    parts.push(cyl('metal', [0, 0.34, -d * 0.46], 0.025, 0.56));
    parts.push(b('metal', [0, 0.62, -d * 0.44], [0.12, 0.03, 0.06]));
    parts.push(cyl('metal', [0, 0.12, -d * 0.46], 0.04, 0.06));
    return { parts };
  },

  stall(item) {
    const { w, d, h } = item;
    const parts = [
      b('ceramic', [-w / 2 + 0.02, h / 2, 0], [0.035, h, d]),
      b('ceramic', [w / 2 - 0.02, h / 2, 0], [0.035, h, d]),
      b('wood', [0, h - 0.05, d / 2 - 0.02], [w, 0.03, 0.03])
    ];
    parts.push(b('wood', [0.06, h / 2 - 0.03, d / 2 - 0.03], [w - 0.24, h - 0.24, 0.03]));
    parts.push(b('metal', [-w / 2 + 0.14, h * 0.5, d / 2 + 0.005], [0.03, 0.1, 0.02]));
    return { parts };
  },

  shower(item) {
    const { w, d, h } = item;
    return {
      parts: [
        b('ceramic', [0, 0.04, 0], [w, 0.08, d]),
        b('tile', [-w / 2 + 0.02, h / 2, 0], [0.04, h, d]),
        b('tile', [0, h / 2, -d / 2 + 0.02], [w, h, 0.04]),
        b('glass', [w / 2 - 0.02, h / 2 - 0.06, 0], [0.012, h - 0.24, d - 0.1], { shadow: 'none' }),
        cyl('metal', [w / 2 - 0.16, h - 0.22, -d / 2 + 0.16], 0.02, 0.5, { rot: [0.9, 0, 0] }),
        cyl('metal', [w / 2 - 0.16, h - 0.42, -d / 2 + 0.3], 0.09, 0.04),
        b('metal', [0, 0.09, 0], [0.12, 0.01, 0.12], { shadow: 'none' })
      ]
    };
  },

  couch(item) {
    const { w, d, h } = item;
    const parts = [
      b('black', [0, 0.12, 0], [w - 0.1, 0.24, d - 0.1]),
      b('fabricBlue', [0, 0.34, 0.02], [w - 0.2, 0.2, d - 0.28]),
      b('fabricBlue', [0, h / 2 + 0.08, -d / 2 + 0.13], [w, h - 0.24, 0.22]),
      b('fabricBlue', [-w / 2 + 0.11, h / 2 - 0.02, 0.02], [0.2, h - 0.34, d - 0.1]),
      b('fabricBlue', [w / 2 - 0.11, h / 2 - 0.02, 0.02], [0.2, h - 0.34, d - 0.1]),
      b('accent', [-w * 0.2, 0.52, 0.04], [0.34, 0.16, 0.3]),
      b('paper', [w * 0.2, 0.52, 0.02], [0.3, 0.14, 0.28])
    ];
    for (const x of [-w / 2 + 0.14, w / 2 - 0.14]) {
      parts.push(b('woodDark', [x, 0.02, 0.02], [0.08, 0.05, d - 0.24]));
    }
    return { parts };
  },

  armchair(item) {
    return BUILDERS.couch({ ...item, w: item.w || 0.9, d: item.d || 0.85, h: item.h || 0.95 });
  },

  coffeeTable(item) {
    const { w, d } = item;
    const parts = [b('woodDark', [0, 0.4, 0], [w, 0.05, d]), b('glass', [0, 0.43, 0], [w - 0.12, 0.01, d - 0.12], { shadow: 'none' })];
    for (const [x, z] of [[-w / 2 + 0.07, -d / 2 + 0.07], [w / 2 - 0.07, -d / 2 + 0.07], [-w / 2 + 0.07, d / 2 - 0.07], [w / 2 - 0.07, d / 2 - 0.07]]) {
      parts.push(b('metal', [x, 0.2, z], [0.035, 0.4, 0.035]));
    }
    parts.push(b('paper', [0.1, 0.445, 0.05], [0.26, 0.02, 0.2], { rot: [0, 0.3, 0] }));
    return { parts };
  },

  rug(item) {
    const { w, d } = item;
    return {
      parts: [
        b('rug', [0, 0.012, 0], [w, 0.02, d], { shadow: 'receive' }),
        b('rugAccent', [0, 0.022, 0], [w - 0.28, 0.012, d - 0.28], { shadow: 'receive' })
      ]
    };
  },

  plant(item) {
    const { h } = item;
    const parts = [
      cyl('ceramic', [0, 0.24, 0], 0.24, 0.48),
      cyl('soil', [0, 0.47, 0], 0.2, 0.03),
      cyl('woodDark', [0, h * 0.55, 0], 0.035, h * 0.75),
      cyl('plant', [0, h * 0.82, 0], 0.36, 0.5),
      cyl('plant', [0.16, h * 1.02, 0.1], 0.28, 0.42),
      cyl('plant', [-0.15, h * 1.06, -0.08], 0.26, 0.38)
    ];
    return { parts };
  },

  whiteboard(item) {
    const { w, h } = item;
    return {
      parts: [
        b('metal', [0, h / 2, 0], [w, h, 0.05]),
        b('paper', [0, h / 2, 0.03], [w - 0.1, h - 0.1, 0.02]),
        b('metal', [0, 0.12, 0.08], [w - 0.1, 0.04, 0.1]),
        b('accent', [-w * 0.2, h * 0.55, 0.045], [0.18, 0.03, 0.02]),
        b('fabricBlue', [w * 0.1, h * 0.4, 0.045], [0.3, 0.03, 0.02])
      ]
    };
  },

  noticeboard(item) {
    const { w, h } = item;
    return {
      parts: [
        b('woodDark', [0, h / 2, 0], [w, h, 0.045]),
        b('cork', [0, h / 2, 0.026], [w - 0.1, h - 0.1, 0.02]),
        b('paper', [-w * 0.2, h * 0.55, 0.04], [0.24, 0.3, 0.01], { rot: [0, 0, 0.03] }),
        b('accent', [w * 0.22, h * 0.45, 0.04], [0.2, 0.26, 0.01], { rot: [0, 0, -0.05] })
      ]
    };
  },

  bench(item) {
    const { w, d } = item;
    const parts = [
      b('wood', [0, 0.44, 0], [w, 0.06, d]),
      b('woodDark', [0, 0.22, -d / 2 + 0.06], [w, 0.44, 0.06]),
      b('woodDark', [0, 0.22, d / 2 - 0.06], [w, 0.44, 0.06])
    ];
    return { parts };
  },

  /**
   * AYAKKABI DOLABI (kullanıcı görevi 12): duvara yaslı tek büyük dolap
   * sistemi. Gözler (raflar) açık; her gözde ayakkabı çiftleri durur.
   * Derinlik düşük tutulur (0.32 m) ki koridorda geçişi daraltmasın.
   */
  shoeCabinet(item) {
    const { w, d, h } = item;
    const parts = [
      b('woodDark', [0, (h - 0.06) / 2, -d / 2 + 0.015], [w, h - 0.06, 0.03]),
      b('woodDark', [-w / 2 + 0.02, (h - 0.06) / 2, 0], [0.04, h - 0.06, d]),
      b('woodDark', [w / 2 - 0.02, (h - 0.06) / 2, 0], [0.04, h - 0.06, d]),
      b('wood', [0, h - 0.02, 0], [w, 0.04, d]),
      b('wood', [0, 0.06, 0], [w, 0.04, d])
    ];
    const shelves = Math.max(2, Math.round(h / 0.34));
    for (let i = 1; i < shelves; i += 1) {
      const y = 0.06 + ((h - 0.1) / (shelves - 1)) * i;
      parts.push(b('wood', [0, y, 0], [w - 0.08, 0.03, d - 0.02]));
    }
    // Göz bölmeleri: dikey ayırıcılar
    const bays = Math.max(2, Math.round(w / 0.55));
    for (let i = 1; i < bays; i += 1) {
      const x = -w / 2 + (w / bays) * i;
      parts.push(b('woodDark', [x, h / 2, 0], [0.03, h - 0.1, d - 0.03]));
    }
    // Ayakkabı çiftleri: her gözde bir çift (deterministik yerleşim).
    for (let bay = 0; bay < bays; bay += 1) {
      const cx = -w / 2 + (w / bays) * (bay + 0.5);
      for (let shelf = 0; shelf < shelves - 1; shelf += 1) {
        if ((bay + shelf) % 3 === 2) continue; // bazı gözler boş kalır
        const y = 0.06 + ((h - 0.1) / (shelves - 1)) * (shelf + 0.5) - 0.04;
        const mat = (bay + shelf) % 2 === 0 ? 'black' : 'woodDark';
        parts.push(b(mat, [cx - 0.07, y, 0.02], [0.12, 0.08, 0.24]));
        parts.push(b(mat, [cx + 0.07, y, 0.02], [0.12, 0.08, 0.24]));
      }
    }
    return { parts };
  },

  crate(item) {
    const { w, d, h } = item;
    const parts = [
      b('wood', [0, h / 2, 0], [w, h, d]),
      b('woodDark', [0, h - 0.03, 0], [w + 0.02, 0.05, d + 0.02]),
      b('woodDark', [-w / 2 + 0.03, h / 2, d / 2 + 0.01], [0.05, h, 0.02]),
      b('woodDark', [w / 2 - 0.03, h / 2, d / 2 + 0.01], [0.05, h, 0.02]),
      b('paper', [0, h * 0.7, d / 2 + 0.025], [w * 0.5, h * 0.2, 0.01])
    ];
    return { parts };
  },

  waterTank(item) {
    const { h } = item;
    return {
      parts: [
        cyl('metal', [0, h / 2, 0], 0.55, h),
        cyl('metal', [0, h + 0.03, 0], 0.58, 0.06),
        cyl('metal', [0, 0.08, 0], 0.58, 0.1),
        b('accent', [0, h * 0.6, 0.54], [0.5, 0.12, 0.03])
      ]
    };
  },

  extinguisher(item) {
    return {
      parts: [
        cyl('accent', [0, 0.32, 0], 0.09, 0.62),
        cyl('black', [0, 0.65, 0], 0.05, 0.08),
        b('black', [0.06, 0.58, 0], [0.03, 0.16, 0.03]),
        b('metal', [0, 0.64, 0.06], [0.06, 0.02, 0.1])
      ]
    };
  },


  /** Masa lambası: taban, gövde, eğik başlık (ışık paneli malzemesi). */
  deskLamp(item) {
    const h = item.h || 0.42;
    return {
      parts: [
        cyl('metal', [0, 0.02, 0], 0.09, 0.04),
        cyl('metal', [0, h * 0.45, 0], 0.018, h * 0.85),
        b('metal', [0, h * 0.88, 0], [0.03, 0.03, 0.16], { rot: [0.6, 0, 0] }),
        cyl('lightPanel', [0, h * 0.93, 0.1], 0.085, 0.09, { rot: [0.5, 0, 0] }),
        cyl('black', [0, h * 0.93, 0.1], 0.088, 0.012, { rot: [0.5, 0, 0] })
      ]
    };
  },

  /** Duvara asılı poster: çerçeve + baskı. */
  poster(item) {
    const { w, h } = item;
    return {
      parts: [
        b('woodDark', [0, (h || 0.9) / 2, 0], [w || 0.7, h || 0.9, 0.03]),
        b('accent', [0, (h || 0.9) / 2, 0.018], [(w || 0.7) - 0.06, (h || 0.9) - 0.06, 0.006]),
        b('paper', [0, (h || 0.9) * 0.72, 0.022], [(w || 0.7) * 0.62, 0.06, 0.004])
      ]
    };
  },

  /** Küçük duvar rafı: konsollar, tahta ve iki kitap. */
  wallShelf(item) {
    const { w, d } = item;
    const shelfW = w || 0.8;
    const shelfD = d || 0.22;
    return {
      parts: [
        b('woodDark', [0, 0, 0], [shelfW, 0.04, shelfD]),
        b('metal', [-shelfW / 2 + 0.06, -0.08, -shelfD / 2 + 0.03], [0.03, 0.16, 0.03]),
        b('metal', [shelfW / 2 - 0.06, -0.08, -shelfD / 2 + 0.03], [0.03, 0.16, 0.03]),
        b('paper', [-shelfW * 0.2, 0.08, 0], [0.05, 0.12, 0.16]),
        b('accent', [-shelfW * 0.1, 0.06, 0], [0.04, 0.09, 0.15], { rot: [0, 0.12, 0] }),
        cyl('ceramic', [shelfW * 0.25, 0.09, 0], 0.04, 0.1)
      ]
    };
  },

  /** Terlik çifti. */
  slippers(item) {
    return {
      parts: [
        b('fabricBlue', [-0.08, 0.025, 0], [0.1, 0.05, 0.24]),
        b('fabricBlue', [0.08, 0.025, 0], [0.1, 0.05, 0.24]),
        b('paper', [-0.08, 0.056, -0.04], [0.09, 0.012, 0.1]),
        b('paper', [0.08, 0.056, -0.04], [0.09, 0.012, 0.1])
      ]
    };
  },

  /** Sırt çantası. */
  backpack(item) {
    const h = item.h || 0.45;
    return {
      parts: [
        b('fabricBlue', [0, h * 0.5, 0], [0.32, h, 0.18]),
        b('black', [0, h * 0.82, -0.1], [0.06, 0.16, 0.03]),
        b('black', [0, h * 0.5, 0.1], [0.24, 0.05, 0.02]),
        b('accent', [0, h * 0.38, 0.095], [0.18, 0.12, 0.02])
      ]
    };
  },

  /** Duvar saati: çerçeve, kadran, akrep/yelkovan. */
  wallClock(item) {
    const r = (item.w || 0.32) / 2;
    return {
      parts: [
        cyl('black', [0, 0, 0], r, 0.05),
        cyl('paper', [0, 0, 0.03], r * 0.86, 0.012),
        b('black', [0, r * 0.3, 0.04], [0.014, r * 0.62, 0.006]),
        b('black', [r * 0.22, 0, 0.042], [r * 0.44, 0.012, 0.006], { rot: [0, 0, 0.4] })
      ]
    };
  },

  /** Su sebili: gövde, damacana, iki musluk. */
  waterDispenser(item) {
    const h = item.h || 1.05;
    return {
      parts: [
        b('paper', [0, h * 0.42, 0], [0.34, h * 0.84, 0.34]),
        b('black', [0, h * 0.84, 0], [0.36, 0.04, 0.36]),
        cyl('glass', [0, h * 0.98, 0], 0.14, 0.3),
        b('metal', [-0.07, h * 0.55, 0.18], [0.05, 0.05, 0.06]),
        b('accent', [0.07, h * 0.55, 0.18], [0.05, 0.05, 0.06])
      ]
    };
  },

  /** Etüt masası: uzun tabla + iki lamba + kablo kanalı. */
  studyTable(item) {
    const { w, d } = item;
    const parts = [
      b('wood', [0, 0.74, 0], [w, 0.05, d]),
      b('woodDark', [0, 0.7, 0], [w - 0.1, 0.06, d - 0.1]),
      b('metal', [0, 0.15, 0], [w - 0.4, 0.03, 0.04])
    ];
    for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) {
      parts.push(b('metal', [x, 0.37, 0], [0.06, 0.7, d - 0.12]));
    }
    for (const x of [-w * 0.28, w * 0.28]) {
      parts.push(cyl('metal', [x, 0.79, -d * 0.28], 0.05, 0.03));
      parts.push(cyl('metal', [x, 0.87, -d * 0.28], 0.012, 0.16));
      parts.push(cyl('lightPanel', [x, 0.95, -d * 0.22], 0.07, 0.06));
    }
    return { parts };
  },

  bin(item) {
    return {
      parts: [cyl('metal', [0, 0.3, 0], 0.16, 0.6), cyl('black', [0, 0.61, 0], 0.17, 0.03)]
    };
  },

  counter(item) {
    const { w, d, h } = item;
    const parts = [
      b('woodDark', [0, (h - 0.08) / 2, 0], [w, h - 0.08, d]),
      b('stone', [0, h - 0.04, 0], [w + 0.06, 0.08, d + 0.06]),
      b('metal', [0, h * 0.45, d / 2 + 0.005], [w - 0.2, 0.03, 0.02]),
      b('metal', [0, h * 0.75, d / 2 + 0.005], [w - 0.2, 0.03, 0.02])
    ];
    for (let i = 0; i < Math.floor(w / 0.7); i += 1) {
      const x = -w / 2 + 0.35 + i * 0.7;
      parts.push(b('metal', [x, (h - 0.08) / 2, d / 2 + 0.01], [0.6, h - 0.2, 0.02]));
      parts.push(b('black', [x + 0.22, h * 0.55, d / 2 + 0.03], [0.03, 0.14, 0.03]));
    }
    // Üst raf
    parts.push(b('metal', [0, h + 0.5, -d / 2 + 0.12], [w - 0.2, 0.04, 0.24]));
    parts.push(b('metal', [0, h + 0.25, -d / 2 + 0.12], [w - 0.2, 0.03, 0.2]));
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) {
      parts.push(b('metal', [x, h + 0.3, -d / 2 + 0.12], [0.03, 0.55, 0.03]));
    }
    return { parts };
  },

  curtain(item) {
    const { w, h } = item;
    return {
      parts: [
        b('fabric', [0, h / 2, 0], [w, h, 0.05]),
        cyl('metal', [0, h + 0.03, 0], 0.018, w + 0.2, { rot: [0, 0, Math.PI / 2] })
      ]
    };
  },

  /**
   * Çamaşır makinesi: önden yüklemeli, beyaz gövde + yuvarlak kapak + üst panel.
   * Ortak banyo bloklarının girişinde (kullanıcı tarifi) kullanılır.
   */
  washingMachine(item) {
    const { w = 0.6, h = 0.85 } = item;
    return {
      parts: [
        b('trim', [0, h / 2, 0], [w, h, w - 0.05]),
        b('metal', [0, h + 0.012, 0], [w * 0.94, 0.024, w * 0.9]),
        // `rot` DİZİ olmalı [x, y, z]: nesne biçimi (r19'da bulundu) matriste NaN
        // üretiyordu ve cam kapak hiç çizilmiyordu (tests/unit/part-transform.test.mjs).
        cyl('glass', [0, h * 0.45, (w - 0.05) / 2 + 0.005], w * 0.28, 0.02, { rot: [Math.PI / 2, 0, 0] }),
        cyl('metal', [0, h * 0.45, (w - 0.05) / 2 + 0.002], w * 0.32, 0.012, { rot: [Math.PI / 2, 0, 0] }),
        b('black', [w * 0.28, h - 0.09, (w - 0.05) / 2 + 0.004], [w * 0.3, 0.1, 0.008]),
        b('black', [-w * 0.28, h * 0.55, (w - 0.05) / 2 + 0.004], [w * 0.16, 0.16, 0.008])
      ]
    };
  },

  mopSink(item) {
    return {
      parts: [
        b('ceramic', [0, 0.3, 0], [0.6, 0.6, 0.5]),
        b('metal', [0, 0.62, 0], [0.64, 0.04, 0.54]),
        cyl('metal', [0, 0.9, -0.2], 0.02, 0.6)
      ]
    };
  },

  paperTowel(item) {
    return {
      parts: [
        b('metal', [0, 1.15, 0], [0.3, 0.4, 0.2]),
        b('paper', [0, 1.05, 0.11], [0.22, 0.24, 0.02])
      ]
    };
  },

  shelfUnit(item) {
    const { w, d, h } = item;
    const parts = [];
    for (let i = 0; i < 4; i += 1) {
      const y = 0.08 + (h - 0.16) * (i / 3);
      parts.push(b('metal', [0, y, 0], [w, 0.04, d]));
    }
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) {
      for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) {
        parts.push(b('metal', [x, h / 2, z], [0.04, h, 0.04]));
      }
    }
    return { parts };
  },

  coveredFurniture(item) {
    const { w, d, h } = item;
    return {
      parts: [
        b('fabric', [0, h / 2, 0], [w, h, d]),
        b('paper', [0, h + 0.005, 0], [w - 0.1, 0.02, d - 0.1])
      ]
    };
  },

  /* ---- YEMEKHANE SOFRA DONANIMI (ALAN 08) -------------------------------
   * Tabak yığını, bardak sırası ve çatal-kaşık tepsisi tek öğede toplanır:
   * her masa için ayrı ayrı onlarca parça üretmek yerine tek iz (w × d) kullanılır.
   * Görsel parçalar masanın üstünde durur; çarpışma yalnız masaya aittir.
   */
  tableware(item) {
    const { w = 0.6, d = 0.3 } = item;
    const parts = [];
    // Tabak yığını
    for (let i = 0; i < 4; i += 1) {
      parts.push(cyl('ceramic', [-w * 0.28, 0.012 + i * 0.022, 0], 0.105, 0.012));
    }
    // Bardak sırası (2 × 3)
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        parts.push(cyl('glass', [w * 0.03 + i * 0.07, 0.06, -d * 0.18 + j * 0.1], 0.028, 0.11));
      }
    }
    // Çatal-kaşık tepsisi
    parts.push(b('metal', [w * 0.3, 0.018, d * 0.16], [0.18, 0.035, 0.11]));
    for (let i = 0; i < 3; i += 1) {
      parts.push(b('metal', [w * 0.3 - 0.05 + i * 0.05, 0.03, d * 0.16], [0.012, 0.012, 0.08]));
    }
    // Peçetelik
    parts.push(b('paper', [-w * 0.02, 0.05, d * 0.24], [0.11, 0.1, 0.11]));
    return { parts };
  },

  /** Servis bankosu önündeki tepsi kızağı. */
  trayRail(item) {
    const { w = 1.6, d = 0.4, h = 0.9 } = item;
    const parts = [
      b('metal', [0, h - 0.06, 0], [w, 0.04, d]),
      b('metal', [0, h - 0.3, 0], [w, 0.03, d * 0.8])
    ];
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) {
      parts.push(b('metal', [x, (h - 0.06) / 2, 0], [0.04, h - 0.06, 0.04]));
    }
    for (let i = 0; i < Math.max(1, Math.round(w / 0.5)); i += 1) {
      const x = -w / 2 + 0.25 + i * 0.5;
      parts.push(b('metal', [x, h - 0.02, 0], [0.42, 0.02, d * 0.9]));
    }
    return { parts };
  },

  /** Masa üstü isimlik (pirinç plaka + eğik tabla). */
  nameplate(item) {
    const { w = 0.3, d = 0.1, h = 0.09 } = item;
    return {
      parts: [
        b('woodDark', [0, h / 2, 0], [w, h, d * 0.35]),
        b('metal', [0, h / 2 + 0.01, d * 0.12], [w * 0.86, h * 0.55, 0.008], { rot: [-0.35, 0, 0] })
      ]
    };
  },

  /** Kitap yığını (3 kitap). */
  books(item) {
    const { w = 0.24, d = 0.17 } = item;
    const parts = [];
    const colors = ['accent', 'paper', 'woodDark'];
    for (let i = 0; i < 3; i += 1) {
      parts.push(b(colors[i % colors.length], [0, 0.018 + i * 0.032, 0], [w - i * 0.01, 0.028, d], {
        rot: [0, i * 0.12, 0]
      }));
    }
    return { parts };
  },

  /** Defter + kalem. */
  notebook(item) {
    const { w = 0.21, d = 0.28 } = item;
    return {
      parts: [
        b('paper', [0, 0.008, 0], [w, 0.012, d]),
        b('black', [0, 0.015, 0], [w + 0.005, 0.002, d * 0.15]),
        b('metal', [w / 2 + 0.02, 0.012, -d / 4], [0.008, 0.008, 0.14], { rot: [0, 0.3, 0] })
      ]
    };
  },

  /** Şarj kablosu + telefon. */
  charger(item) {
    return {
      parts: [
        b('black', [0, 0.01, 0], [0.07, 0.014, 0.14]),
        b('lightPanel', [0, 0.005, 0.02], [0.058, 0.002, 0.11]),
        b('black', [-0.09, 0.006, -0.04], [0.18, 0.006, 0.008], { rot: [0, 0.5, 0] }),
        b('black', [-0.16, 0.006, -0.11], [0.008, 0.006, 0.16], { rot: [0, 0.2, 0] })
      ]
    };
  },

  /** Yastık. */
  pillow(item) {
    const { w = 0.52, d = 0.32, h = 0.12 } = item;
    return {
      parts: [
        b('paper', [0, h / 2, 0], [w, h, d]),
        b('fabric', [0, h / 2, -d * 0.42], [w * 0.96, h * 0.8, 0.02])
      ]
    };
  },

  /** Katlanmış battaniye. */
  blanket(item) {
    const { w = 0.92, d = 0.62, h = 0.14 } = item;
    return {
      parts: [
        b('fabric', [0, h / 2, 0], [w, h, d]),
        b('accent', [0, h - 0.02, 0], [w + 0.02, 0.03, d * 0.28])
      ]
    };
  },

  /** Tek kişilik yatak (öğretmen odası). Ranza değil. */
  bed(item) {
    const { w = 1.0, d = 2.0, h = 0.55 } = item;
    const parts = [
      b('woodDark', [0, 0.16, 0], [w, 0.16, d]),
      b('wood', [0, h - 0.1, 0], [w - 0.06, 0.2, d - 0.06])
    ];
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) {
      for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) {
        parts.push(b('woodDark', [x, 0.08, z], [0.06, 0.16, 0.06]));
      }
    }
    parts.push(b('paper', [0, h + 0.015, -d / 2 + 0.28], [w - 0.22, 0.05, 0.34]));
    parts.push(b('fabric', [0, h + 0.005, d * 0.14], [w - 0.1, 0.06, d * 0.56]));
    // Başlık yatağın üst yüzeyinin 2.5 cm altında biter: eş düzlemli yüz yok.
    parts.push(b('woodDark', [0, h * 0.55 - 0.025, -d / 2 + 0.02], [w, h * 0.9, 0.05]));
    return { parts };
  },

  /** Komodin: gövde + iki çekmece + üst tabla. */
  nightstand(item) {
    const { w = 0.45, d = 0.45, h = 0.55 } = item;
    const parts = [
      b('wood', [0, h / 2, 0], [w, h, d]),
      b('woodDark', [0, h / 2 + 0.08, d / 2 + 0.005], [w - 0.06, 0.18, 0.02]),
      b('metal', [0, h / 2 + 0.08, d / 2 + 0.02], [0.08, 0.02, 0.02])
    ];
    return { parts };
  },

  /** Masa tenisi masası: tabliye, çizgiler, file ve ayaklar. */
  tableTennis(item) {
    const { w = 2.74, d = 1.52, h = 0.76 } = item;
    const parts = [
      b('plant', [0, h, 0], [w, 0.03, d]),
      b('paper', [0, h + 0.016, 0], [w - 0.04, 0.004, 0.02]),
      b('paper', [0, h + 0.016, 0], [0.02, 0.004, d - 0.04]),
      b('black', [0, h + 0.09, 0], [0.01, 0.14, d + 0.3]),
      b('paper', [0, h + 0.165, 0], [0.012, 0.01, d + 0.3])
    ];
    for (const x of [-w / 4, w / 4]) {
      for (const z of [-d / 4, d / 4]) {
        parts.push(b('metal', [x, h / 2, z], [0.05, h, 0.05]));
      }
    }
    return { parts };
  },

  /** Skor tabelası: çerçeve + koyu panel (skor HUD'dan okunur). */
  scoreBoard(item) {
    const { w = 0.9, h = 0.6 } = item;
    return {
      parts: [
        b('black', [0, h / 2, 0], [w, h, 0.05]),
        b('metal', [0, h / 2, 0.03], [w - 0.06, h - 0.06, 0.01]),
        b('lightPanel', [0, h / 2, 0.04], [w - 0.14, h - 0.14, 0.006])
      ]
    };
  },

  /** Top sepeti: silindirik sepet + toplar. */
  ballBasket(item) {
    const { w = 0.4, h = 0.35 } = item;
    const parts = [
      cyl('woodDark', [0, h / 2, 0], w / 2, h),
      cyl('black', [0, h + 0.01, 0], w / 2 - 0.03, 0.01)
    ];
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      parts.push(cyl('paper', [Math.cos(a) * 0.08, h + 0.02, Math.sin(a) * 0.08], 0.02, 0.02));
    }
    return { parts };
  },

  /** Raket askısı: direk + kancalar + iki raket. */
  rackStand(item) {
    const { w = 0.5, h = 1.1 } = item;
    const parts = [
      b('metal', [0, 0.02, 0], [w, 0.04, 0.3]),
      b('metal', [0, h / 2, 0], [0.04, h, 0.04]),
      b('metal', [0, h - 0.06, 0], [w, 0.04, 0.04])
    ];
    for (const x of [-w / 4, w / 4]) {
      parts.push(cyl('wood', [x, h - 0.22, 0.04], 0.075, 0.012, { rot: [Math.PI / 2, 0, 0] }));
      parts.push(cyl('woodDark', [x, h - 0.34, 0.04], 0.014, 0.14));
    }
    return { parts };
  },

  /** Duvar koruma minderi: ince panel + dikiş çizgileri. */
  wallPad(item) {
    const { w = 2.4, h = 1.4 } = item;
    const parts = [b('fabric', [0, h / 2, 0], [w, h, 0.06])];
    for (let i = 1; i < 4; i += 1) {
      parts.push(b('black', [0, (h * i) / 4, 0.032], [w - 0.06, 0.012, 0.004]));
    }
    return { parts };
  },

  /** Askılık: taban, direk ve kancalar. */
  coatRack(item) {
    const { h = 1.75 } = item;
    const parts = [
      cyl('metal', [0, h / 2, 0], 0.022, h),
      cyl('metal', [0, 0.02, 0], 0.22, 0.04)
    ];
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      parts.push(cyl('woodDark', [Math.cos(a) * 0.09, h - 0.12, Math.sin(a) * 0.09], 0.015, 0.18, {
        rot: [0, 0, Math.PI / 2]
      }));
    }
    return { parts };
  }
};

/**
 * DUVARA ASILAN EŞYALARIN YÜKSEKLİĞİ (metre, zemin kotundan itibaren).
 * Önceden tüm `mount: true` eşyalar zemine oturuyordu: panolar, saatler ve
 * aynalar yerde duruyordu. Montaj yüksekliği artık tür başına tanımlı.
 */
export const MOUNT_LIFT = Object.freeze({
  noticeboard: 1.35,
  whiteboard: 1.05,
  painting: 1.42,
  poster: 1.5,
  mirror: 1.05,
  wallClock: 2.05,
  wallShelf: 1.45,
  curtain: 0.55,
  extinguisher: 0.95,
  paperTowel: 1.1,
  sign: 1.6
});

export function mountLiftFor(type) {
  return MOUNT_LIFT[type] ?? 1.2;
}

export function buildFurnitureItem(item) {
  const builder = BUILDERS[item.type];
  if (!builder) {
    return { parts: [b('wood', [0, item.h / 2, 0], [item.w, item.h, item.d])], unknown: true };
  }
  return builder(item);
}

export const FURNITURE_TYPES = Object.keys(BUILDERS);
