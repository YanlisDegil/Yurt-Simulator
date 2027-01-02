/**
 * PBR MALZEME KATALOĞU (ALAN 27)
 *
 * Malzemelerin fiziksel parametreleri (renk, pürüzlülük, metaliklik, kaplama,
 * saydamlık, çift yüz) burada tek yerde tutulur. `src/render/materials.js` bu
 * tabloyu uygular; Node testleri Three.js olmadan tabloyu ve kodun uyumunu denetler.
 *
 * Değerler sanat yönetimi kararıdır (provisional): gerçek fotoğrafla ölçülmedi.
 */

export const PBR_CATALOG = Object.freeze({
  // --- yapı yüzeyleri -------------------------------------------------------
  wall: { color: 0xe9e2d4, roughness: 0.92, metalness: 0 },
  wallDark: { color: 0x8f8272, roughness: 0.9, metalness: 0 },
  wallAccent: { color: 0xa8bcb0, roughness: 0.9, metalness: 0 },
  wallAccentWarm: { color: 0xc9a880, roughness: 0.9, metalness: 0 },
  ceiling: { color: 0xf7f4ec, roughness: 0.95, metalness: 0 },
  facade: { color: 0xc7bda6, roughness: 0.86, metalness: 0 },
  trim: { color: 0x6e5a48, roughness: 0.62, metalness: 0, texture: 'oak' },
  sill: { color: 0xcfc6b6, roughness: 0.6, metalness: 0 },
  concrete: { color: 0x9a978d, roughness: 0.88, metalness: 0, texture: 'aggregate' },
  stone: { color: 0xa7a297, roughness: 0.78, metalness: 0, texture: 'aggregate' },
  stairTread: { color: 0xa4713f, roughness: 0.52, metalness: 0, texture: 'oak' },
  stairRiser: { color: 0xc9c1b0, roughness: 0.85, metalness: 0, texture: 'aggregate' },
  terrazzo: { color: 0xd8cdbb, roughness: 0.55, metalness: 0, texture: 'tile' },
  tile: { color: 0xe2e8e4, roughness: 0.35, metalness: 0, texture: 'tile' },
  vinyl: { color: 0x8a988f, roughness: 0.52, metalness: 0, texture: 'linoleum' },
  // --- mobilya / dekor ------------------------------------------------------
  wood: { color: 0x9a6b43, roughness: 0.55, metalness: 0, texture: 'wood' },
  woodDark: { color: 0x5a4030, roughness: 0.6, metalness: 0 },
  cork: { color: 0xb08a5a, roughness: 0.8, metalness: 0 },
  metal: { color: 0x9aa0a3, roughness: 0.32, metalness: 0.75 },
  black: { color: 0x22262a, roughness: 0.45, metalness: 0.05 },
  ceramic: { color: 0xf3f1ea, roughness: 0.18, metalness: 0, physical: true, clearcoat: 0.5 },
  mirror: { color: 0xd7e4e6, roughness: 0.08, metalness: 0.9 },
  glass: { color: 0xcfe0dd, roughness: 0.08, metalness: 0, physical: true, transparent: true, opacity: 0.26 },
  windowGlass: { color: 0xd6e6e4, roughness: 0.06, metalness: 0, physical: true, transparent: true, opacity: 0.2 },
  fabric: { color: 0xdcd6c6, roughness: 0.96, metalness: 0, texture: 'fabric' },
  fabricBlue: { color: 0x5b7285, roughness: 0.96, metalness: 0, texture: 'fabric' },
  rug: { color: 0x8a5a42, roughness: 0.95, metalness: 0 },
  rugAccent: { color: 0x9c8064, roughness: 0.95, metalness: 0 },
  paper: { color: 0xf5f3ea, roughness: 0.85, metalness: 0 },
  accent: { color: 0xc1663f, roughness: 0.6, metalness: 0 },
  plant: { color: 0x3f6b3a, roughness: 0.85, metalness: 0 },
  soil: { color: 0x4a3b2f, roughness: 0.95, metalness: 0 },
  lightPanel: { color: 0xfaf7ef, roughness: 0.4, metalness: 0, emissive: 0xfff0d2 },
  roof: { color: 0x6f6b63, roughness: 0.9, metalness: 0 },
  asphalt: { color: 0x4a4b4d, roughness: 0.95, metalness: 0 },
  grass: { color: 0x7f8f5f, roughness: 0.95, metalness: 0, texture: 'grass' }
});

/**
 * Katalogda tanımlı olmayan anahtarlar.
 *
 * r18: yapı/dekor renkleri kataloğa taşındı (tek doğruluk kaynağı); kalanlar
 * yalnız **vertex rengiyle** boyanan kit/NPC malzemeleridir — rengi geometri
 * taşıdığı için katalogda renk tutmak yanıltıcı olurdu.
 */
export const CATALOG_EXEMPT = Object.freeze([
  'kitSolid', 'kitMetal', 'kitGlass', 'kitEmissive'
]);

const UNIT = ['roughness', 'metalness', 'opacity', 'clearcoat'];

/** Katalogdaki değerlerin fiziksel olarak geçerli olduğunu denetler. */
export function validateCatalog(catalog = PBR_CATALOG) {
  const problems = [];
  for (const [key, entry] of Object.entries(catalog)) {
    for (const field of UNIT) {
      if (entry[field] === undefined) continue;
      const value = entry[field];
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        problems.push({ key, field, value, message: `${key}.${field} 0..1 aralığında değil` });
      }
    }
    if (!Number.isFinite(entry.color)) problems.push({ key, field: 'color', message: `${key} rengi yok` });
  }
  return problems;
}

/** Katalog + istisna listesi, malzeme anahtarlarının tamamını kapsıyor mu? */
export function missingCatalogKeys(keys) {
  const covered = new Set([...Object.keys(PBR_CATALOG), ...CATALOG_EXEMPT]);
  return keys.filter((key) => !covered.has(key));
}

/**
 * YÜZEY HARİTASI ATAMALARI (r18)
 *
 * `surface`: `src/render/surface-textures.js` içindeki yüzey kimliği → normal +
 * ORM haritaları bu yüzeyden üretilir. `repeat`: doku tekrar sayısı (albedo ile
 * aynı olmalı, aksi hâlde damar/derz kayması görünür). `normalScale`: kabartma
 * şiddeti. `envMapIntensity`: r17 HDRI ortam haritasının malzeme başına yansıma
 * katkısı (ayna/metal 1'e yakın, mat duvar <1).
 *
 * Aynı `surface|repeat` çiftini paylaşan malzemeler **tek doku** kullanır
 * (`materials.js` içindeki önbellek) — bellek bütçesi bu yüzden düşük kalır.
 */
export const SURFACE_ASSIGNMENT = Object.freeze({
  wall: { surface: 'plaster', repeat: 2.5, normalScale: 0.5, envMapIntensity: 0.8 },
  wallAccent: { surface: 'plaster', repeat: 2.5, normalScale: 0.5, envMapIntensity: 0.8 },
  wallAccentWarm: { surface: 'plaster', repeat: 2.5, normalScale: 0.5, envMapIntensity: 0.8 },
  wallDark: { surface: 'plaster', repeat: 2.5, normalScale: 0.35, envMapIntensity: 0.75 },
  ceiling: { surface: 'plaster', repeat: 2.5, normalScale: 0.35, envMapIntensity: 0.7 },
  facade: { surface: 'stucco', repeat: 3, normalScale: 0.85, envMapIntensity: 0.85 },
  trim: { surface: 'oak', repeat: 1.1, normalScale: 0.5, envMapIntensity: 0.85 },
  wood: { surface: 'wood', repeat: 1.6, normalScale: 0.5, envMapIntensity: 0.85 },
  woodDark: { surface: 'wood', repeat: 1.6, normalScale: 0.55, envMapIntensity: 0.85 },
  stairTread: { surface: 'oak', repeat: 1.1, normalScale: 0.55, envMapIntensity: 0.9 },
  stairRiser: { surface: 'aggregate', repeat: 3, normalScale: 0.4, envMapIntensity: 0.85 },
  concrete: { surface: 'aggregate', repeat: 3, normalScale: 0.45, envMapIntensity: 0.8 },
  stone: { surface: 'aggregate', repeat: 3, normalScale: 0.42, envMapIntensity: 0.85 },
  terrazzo: { surface: 'tile', repeat: 1, normalScale: 0.45, envMapIntensity: 0.9 },
  tile: { surface: 'tile', repeat: 1, normalScale: 0.8, envMapIntensity: 1.0 },
  vinyl: { surface: 'linoleum', repeat: 2.2, normalScale: 0.4, envMapIntensity: 0.9 },
  fabric: { surface: 'fabric', repeat: 2, normalScale: 0.7, envMapIntensity: 0.7 },
  fabricBlue: { surface: 'fabric', repeat: 2, normalScale: 0.7, envMapIntensity: 0.7 },
  grass: { surface: 'grass', repeat: 8, normalScale: 0.9, envMapIntensity: 0.7 },
  asphalt: { surface: 'aggregate', repeat: 3, normalScale: 0.55, envMapIntensity: 0.8 },
  metal: { surface: 'brushedMetal', repeat: 4, normalScale: 0.45, envMapIntensity: 1.25 },
  // Kit geometrisi UV taşımaz (vertex rengiyle boyanır) → yalnız yansıma katkısı.
  kitMetal: { surface: null, envMapIntensity: 1.2 },
  mirror: { surface: null, envMapIntensity: 1.4 },
  ceramic: { surface: null, envMapIntensity: 1.05 },
  glass: { surface: null, envMapIntensity: 1.0 },
  windowGlass: { surface: null, envMapIntensity: 1.0 },
  lightPanel: { surface: null, envMapIntensity: 0.6 }
});

const UNIT_FIELDS = ['normalScale', 'envMapIntensity', 'repeat'];

/** Yüzey atamalarını doğrular: bilinmeyen yüzey, aralık dışı değer, sıfır tekrar. */
export function validateSurfaceAssignment(assignment = SURFACE_ASSIGNMENT, surfaceIds = []) {
  const known = new Set(surfaceIds);
  const problems = [];
  for (const [key, spec] of Object.entries(assignment)) {
    if (spec.surface !== null && spec.surface !== undefined && !known.has(spec.surface)) {
      problems.push({ key, field: 'surface', message: `${key}: bilinmeyen yüzey "${spec.surface}"` });
    }
    for (const field of UNIT_FIELDS) {
      const value = spec[field];
      if (value === undefined) continue;
      if (!Number.isFinite(value) || value <= 0) {
        problems.push({ key, field, value, message: `${key}.${field} pozitif sayı olmalı` });
      }
    }
    if (spec.normalScale !== undefined && spec.normalScale > 4) {
      problems.push({ key, field: 'normalScale', message: `${key}.normalScale çok yüksek` });
    }
    if (spec.envMapIntensity !== undefined && spec.envMapIntensity > 3) {
      problems.push({ key, field: 'envMapIntensity', message: `${key}.envMapIntensity çok yüksek` });
    }
  }
  return problems;
}
