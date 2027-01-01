/**
 * MALZEME KAYDI — mimari ve mobilya parçalarının `mat` anahtarlarını Three.js
 * materyallerine çevirir. Dokular prosedürel üretilir (harici görsel yok),
 * böylece ilk yükleme ağ beklemesi olmadan tamamlanır.
 *
 * r18 — PBR HARİTA HATTI:
 *   • albedo  : canvas (renk dokusu, sRGB) — r17'den beri var
 *   • normal  : `surface-textures.js` yükseklik alanından Sobel türevi (doğrusal)
 *   • ORM     : r = AO, g = pürüzlülük çarpanı, b = metaliklik çarpanı (doğrusal)
 *   • `envMapIntensity`: r17 HDRI ortam haritasının malzeme başına katkısı
 * Tek paylaşılan `bumpMap` (grain) kaldırıldı: yüzey başına gerçek normal harita
 * onun yerini aldı (çift perturbasyon ve fazladan doku örneklemesi yok).
 *
 * Kalite profilleri dokuların çözünürlüğünü ve anizotropisini gerçekten değiştirir
 * (QUALITY / PERF gereksinimi): düşük profilde 128², yüksek profilde 512².
 * Normal/ORM haritaları yarım çözünürlükte üretilir (bellek bütçesi: performance.md §1a).
 */

import * as THREE from 'three';
import { MATERIAL_KEYS, EXTRA_MATERIAL_KEYS, MATERIAL_SIDE_POLICY } from './material-keys.js';
import { PBR_CATALOG, CATALOG_EXEMPT, SURFACE_ASSIGNMENT, validateCatalog, validateSurfaceAssignment } from './material-catalog.js';
import { buildSurfaceMaps, SURFACE_IDS } from './surface-textures.js';

function seededNoise(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function createMaterials({ textureSize = 512, anisotropy = 4 } = {}) {
  const size = textureSize;
  const paintings = [];

  /**
   * Piksel tamponundan doku (normal/ORM). `DataTexture` canvas'a ihtiyaç duymaz;
   * aynı üretici Node'da da (önizleme/test) çalışır.
   */
  function dataTexture({ width, height, data }, { repeat = 1, srgb = false } = {}) {
    const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = anisotropy;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    paintings.push(texture);
    return texture;
  }

  // Yüzey haritaları `surface|repeat` başına BİR kez üretilir; aynı yüzeyi
  // paylaşan malzemeler (ör. wall/ceiling → plaster) tek dokuyu kullanır.
  const surfaceCache = new Map();
  const mapSize = Math.max(16, Math.round(size / 2));
  function surfaceMaps(surfaceId, repeat = 1) {
    const key = `${surfaceId}|${repeat}`;
    const hit = surfaceCache.get(key);
    if (hit) return hit;
    const { normal, orm } = buildSurfaceMaps(surfaceId, mapSize);
    const entry = {
      surface: surfaceId,
      normalMap: dataTexture(normal, { repeat }),
      ormMap: dataTexture(orm, { repeat })
    };
    surfaceCache.set(key, entry);
    return entry;
  }

  function canvasTexture(painter, repeat = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    painter(ctx, size, seededNoise(812731));
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    paintings.push(texture);
    return texture;
  }

  const plaster = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#ddd7c9';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 14000; i += 1) {
      const a = 0.02 + random() * 0.03;
      ctx.fillStyle = random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(80,74,62,${a})`;
      const px = random() * s;
      const py = random() * s;
      ctx.fillRect(px, py, 1 + random() * 2, 1 + random() * 2);
    }
  }, 2.5);

  const tile = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#77736a';
    ctx.fillRect(0, 0, s, s);
    const count = 5;
    const cell = s / count;
    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        ctx.fillStyle = random() > 0.4 ? '#c9c5b9' : '#d5d2c7';
        ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
      }
    }
  });

  const wood = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#8b6747';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i += 1) {
      const y = random() * s;
      ctx.strokeStyle = random() > 0.5 ? 'rgba(46,26,14,0.16)' : 'rgba(232,196,146,0.13)';
      ctx.lineWidth = 1 + random() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.3, y - 6, s * 0.7, y + 6, s, y + random() * 4 - 2);
      ctx.stroke();
    }
  }, 1.6);

  const fabric = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#6a746a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i += 1) {
      ctx.fillStyle = random() > 0.5 ? 'rgba(238,236,220,0.07)' : 'rgba(12,18,14,0.08)';
      ctx.fillRect(random() * s, random() * s, 1, 1);
    }
  }, 2);

  const grass = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#5c6b45';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 12000; i += 1) {
      ctx.fillStyle = random() > 0.5 ? 'rgba(120,140,90,0.4)' : 'rgba(60,72,44,0.4)';
      ctx.fillRect(random() * s, random() * s, 2, 2);
    }
  }, 8);

  // Linolyum: zeminde tek renk düzlem yerine ince benek + aşınma izleri.
  const linoleum = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#7d8c84';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 26000; i += 1) {
      const tone = random();
      ctx.fillStyle = tone > 0.66
        ? `rgba(226,232,226,${0.08 + random() * 0.12})`
        : tone > 0.33
          ? `rgba(38,54,48,${0.06 + random() * 0.1})`
          : `rgba(150,164,154,${0.06 + random() * 0.1})`;
      ctx.fillRect(random() * s, random() * s, 1 + random() * 2.5, 1 + random() * 2.5);
    }
    // Damar çizgileri (linolyumda karakteristik)
    for (let i = 0; i < 40; i += 1) {
      ctx.strokeStyle = `rgba(60,76,70,${0.05 + random() * 0.06})`;
      ctx.lineWidth = 0.6 + random() * 1.4;
      ctx.beginPath();
      const y = random() * s;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.4, y + random() * 24 - 12, s * 0.6, y + random() * 24 - 12, s, y);
      ctx.stroke();
    }
  }, 2.2);

  // Agrega: mermer/terrazzo kırıntısı + çimento matrisi (basamak ve ıslak hacim).
  const aggregate = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#9d9a90';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i += 1) {
      const r = 1.5 + random() * 5;
      const bright = random();
      ctx.fillStyle = bright > 0.7
        ? `rgba(238,236,228,${0.5 + random() * 0.4})`
        : bright > 0.35
          ? `rgba(176,172,160,${0.5 + random() * 0.3})`
          : `rgba(96,92,84,${0.35 + random() * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(random() * s, random() * s, r, r * (0.6 + random() * 0.6), random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 12000; i += 1) {
      ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,38,34,0.06)';
      ctx.fillRect(random() * s, random() * s, 1, 1);
    }
  }, 3);

  // Meşe kaplama: merdiven basamağı için daha sıcak ve belirgin damar.
  const oak = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#a2733f';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 130; i += 1) {
      const y = random() * s;
      const dark = random() > 0.45;
      ctx.strokeStyle = dark ? `rgba(74,44,22,${0.14 + random() * 0.16})` : `rgba(236,196,142,${0.1 + random() * 0.12})`;
      ctx.lineWidth = 0.8 + random() * 3.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.25, y - 8, s * 0.55, y + 9, s * 0.75, y + random() * 6 - 3);
      ctx.bezierCurveTo(s * 0.86, y + random() * 6 - 3, s * 0.94, y + random() * 6 - 3, s, y + random() * 4 - 2);
      ctx.stroke();
    }
    // Budak izleri
    for (let i = 0; i < 6; i += 1) {
      const bx = random() * s;
      const by = random() * s;
      ctx.strokeStyle = 'rgba(58,34,16,0.22)';
      ctx.lineWidth = 1.6;
      for (let k = 1; k <= 4; k += 1) {
        ctx.beginPath();
        ctx.ellipse(bx, by, 3 + k * 3, 2 + k * 2, 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, 1.1);

  // Dış cephe: ince sıva + hafif renk oynaması (uzaktan düz kutu görünmesin).
  const stucco = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#c8bda6';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 18000; i += 1) {
      const v = random();
      ctx.fillStyle = v > 0.55 ? `rgba(255,252,242,${0.04 + random() * 0.08})` : `rgba(120,108,90,${0.03 + random() * 0.07})`;
      ctx.fillRect(random() * s, random() * s, 1 + random() * 3, 1 + random() * 3);
    }
    for (let i = 0; i < 60; i += 1) {
      ctx.strokeStyle = `rgba(96,86,72,${0.03 + random() * 0.05})`;
      ctx.lineWidth = 0.6 + random();
      ctx.beginPath();
      ctx.moveTo(random() * s, 0);
      ctx.lineTo(random() * s, s);
      ctx.stroke();
    }
  }, 3);

  const toledo = (color, roughness = 0.9, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  const materials = {
    wall: toledo(0xe9e2d4, 0.92, { map: plaster }),
    wallDark: toledo(0x8f8272, 0.9),
    wallAccent: toledo(0xa8bcb0, 0.9, { map: plaster }),
    wallAccentWarm: toledo(0xc9a880, 0.9, { map: plaster }),
    facade: toledo(0xc7bda6, 0.86, { map: stucco }),
    trim: toledo(0x6e5a48, 0.62, { map: oak }),
    sill: toledo(0xcfc6b6, 0.6),
    ceiling: toledo(0xf7f4ec, 0.95, { map: plaster }),
    concrete: toledo(0x9a978d, 0.88, { map: aggregate }),
    stone: toledo(0xa7a297, 0.78, { map: aggregate }),
    stairTread: toledo(0xa4713f, 0.52, { map: oak }),
    stairRiser: toledo(0xc9c1b0, 0.85, { map: aggregate }),
    terrazzo: toledo(0xd8cdbb, 0.55, { map: tile }),
    tile: toledo(0xe2e8e4, 0.35, { map: tile }),
    vinyl: toledo(0x8a988f, 0.52, { map: linoleum }),
    wood: toledo(0x9a6b43, 0.55, { map: wood }),
    woodDark: toledo(0x5a4030, 0.6, {}),
    cork: toledo(0xb08a5a, 0.8),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a3, metalness: 0.75, roughness: 0.32 }),
    black: toledo(0x22262a, 0.45),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf3f1ea, roughness: 0.18, clearcoat: 0.5, clearcoatRoughness: 0.15 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xd7e4e6, metalness: 0.9, roughness: 0.08 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xcfe0dd,
      metalness: 0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.26,
      transmission: 0.5,
      thickness: 0.04,
      ior: 1.48,
      depthWrite: false,
      side: THREE.FrontSide
    }),
    // Pencere camı: içeriden ve dışarıdan görünür, iki yüzlü.
    windowGlass: new THREE.MeshPhysicalMaterial({
      color: 0xd6e6e4,
      metalness: 0,
      roughness: 0.06,
      transparent: true,
      opacity: 0.2,
      transmission: 0.6,
      thickness: 0.02,
      ior: 1.48,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    fabric: toledo(0xdcd6c6, 0.96, { map: fabric }),
    fabricBlue: toledo(0x5b7285, 0.96, { map: fabric }),
    rug: toledo(0x8a5a42, 0.95),
    rugAccent: toledo(0x9c8064, 0.95),
    paper: toledo(0xf5f3ea, 0.85),
    accent: toledo(0xc1663f, 0.6),
    plant: toledo(0x3f6b3a, 0.85),
    soil: toledo(0x4a3b2f, 0.95),
    lightPanel: new THREE.MeshStandardMaterial({ color: 0xfaf7ef, emissive: 0xfff0d2, emissiveIntensity: 1.6, roughness: 0.4 }),
    roof: toledo(0x6f6b63, 0.9),
    asphalt: toledo(0x4a4b4d, 0.95),
    grass: toledo(0x7f8f5f, 0.95, { map: grass }),

    // Kit nesneleri (Tur C) tek geometride vertex rengi taşır; bu dört materyal
    // malzeme grubunu temsil eder. Rengi vertex'ten alır (color = beyaz).
    kitSolid: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.72, metalness: 0.02 }),
    kitMetal: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, metalness: 0.82 }),
    // NPC gövdesi: cilt + kumaş tek geometride vertex rengiyle ayrışır. sheen
    // hafif deri/kumaş yumuşaklığı verir; düşük yansıma plastik görünümü kırar.
    npcBody: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0xffe7d2),
      clearcoat: 0.0,
      flatShading: false
    }),
    kitGlass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.FrontSide
    }),
    // Pencere camı: içeriden ve dışarıdan görünür, iki yüzlü.
    windowGlass: new THREE.MeshPhysicalMaterial({
      color: 0xd6e6e4,
      metalness: 0,
      roughness: 0.06,
      transparent: true,
      opacity: 0.2,
      transmission: 0.6,
      thickness: 0.02,
      ior: 1.48,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    kitEmissive: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: 0xfff0d2, emissiveIntensity: 1.1, roughness: 0.5 })
  };

  const missing = [...MATERIAL_KEYS, ...EXTRA_MATERIAL_KEYS].filter((key) => !materials[key]);
  if (missing.length) {
    throw new Error(`Malzeme kaydı eksik: ${missing.join(', ')}`);
  }

  // ALAN 27: PBR kataloğu tek doğruluk kaynağıdır. Katalog değerleri kayıt
  // üzerine uygulanır; geçersiz değer oyunu çökertmez, tek uyarı bırakır.
  const catalogProblems = validateCatalog();
  if (catalogProblems.length && typeof console !== 'undefined') {
    console.warn('[materials] PBR katalog uyarısı:', catalogProblems[0].message);
  }
  for (const [key, entry] of Object.entries(PBR_CATALOG)) {
    const material = materials[key];
    if (!material) continue;
    // Renk de katalogdan gelir: tek doğruluk kaynağı (r18). `materials` bloğundaki
    // renkler yalnız BAŞLANGIÇ değeridir; katalog her zaman kazanır.
    if (entry.color !== undefined && material.color) material.color.setHex(entry.color);
    if (entry.emissive !== undefined && material.emissive) material.emissive.setHex(entry.emissive);
    if (entry.roughness !== undefined) material.roughness = entry.roughness;
    if (entry.metalness !== undefined) material.metalness = entry.metalness;
    if (entry.opacity !== undefined) material.opacity = entry.opacity;
    if (entry.transparent) material.transparent = true;
    if (entry.clearcoat !== undefined && 'clearcoat' in material) material.clearcoat = entry.clearcoat;
    const side = MATERIAL_SIDE_POLICY[key];
    if (side === 'front') material.side = THREE.FrontSide;
    if (side === 'double') material.side = THREE.DoubleSide;
    material.needsUpdate = true;
  }

  // r18: yüzey haritaları (normal + ORM) ve HDRI yansıma katkısı.
  const surfaceProblems = validateSurfaceAssignment(SURFACE_ASSIGNMENT, SURFACE_IDS);
  if (surfaceProblems.length && typeof console !== 'undefined') {
    console.warn('[materials] yüzey ataması uyarısı:', surfaceProblems[0].message);
  }
  for (const [key, spec] of Object.entries(SURFACE_ASSIGNMENT)) {
    const material = materials[key];
    if (!material) continue;
    if (spec.surface) {
      const maps = surfaceMaps(spec.surface, spec.repeat ?? 1);
      const scale = spec.normalScale ?? 0.6;
      material.normalMap = maps.normalMap;
      material.normalScale = new THREE.Vector2(scale, scale);
      // glTF ORM paketlemesi: tek doku üç kanalı besler (ao.r / rough.g / metal.b).
      material.aoMap = maps.ormMap;
      material.aoMapIntensity = 1;
      material.roughnessMap = maps.ormMap;
      material.metalnessMap = maps.ormMap;
    }
    if (spec.envMapIntensity !== undefined) material.envMapIntensity = spec.envMapIntensity;
    material.needsUpdate = true;
  }

  return {
    materials,
    keys: MATERIAL_KEYS,
    get(key) {
      return materials[key] || materials.concrete;
    },
    owns(material) {
      return Object.values(materials).includes(material);
    },
    /** Çalışma zamanında üretilen malzemeyi (ör. NPC kafa normal map'i) kaydeder. */
    register(key, material) {
      materials[key] = material;
      return material;
    },
    /** Üretilen doku sayısı/boyutu (bellek denetimi ve testler için). */
    stats() {
      const total = paintings.reduce((sum, texture) => sum + texture.image.width * texture.image.height, 0);
      return { textures: paintings.length, mapSize, texels: total };
    },
    dispose() {
      for (const texture of paintings) texture.dispose();
      for (const material of new Set(Object.values(materials))) {
        for (const slot of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) {
          const texture = material[slot];
          if (texture && !paintings.includes(texture)) texture.dispose();
        }
        material.dispose();
      }
      paintings.length = 0;
      surfaceCache.clear();
    }
  };
}
