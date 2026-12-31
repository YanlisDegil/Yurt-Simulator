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
  wood: { color: 0x9a6b43, roughness: 0.55, metalness: 0, texture: 'wood', bump: 'grain' },
  woodDark: { color: 0x5a4030, roughness: 0.6, metalness: 0, bump: 'grain' },
  cork: { color: 0xb08a5a, roughness: 0.8, metalness: 0 },
  metal: { color: 0x9aa0a3, roughness: 0.32, metalness: 0.75 },
  black: { color: 0x22262a, roughness: 0.45, metalness: 0.05 },
  ceramic: { color: 0xf3f1ea, roughness: 0.18, metalness: 0, physical: true, clearcoat: 0.5 },
  mirror: { color: 0xd7e4e6, roughness: 0.08, metalness: 0.9 },
  glass: { color: 0xcfe0dd, roughness: 0.08, metalness: 0, physical: true, transparent: true, opacity: 0.26 },
  windowGlass: { color: 0xd6e6e4, roughness: 0.06, metalness: 0, physical: true, transparent: true, opacity: 0.2 },
  fabric: { color: 0xdcd6c6, roughness: 0.96, metalness: 0, texture: 'fabric' },
  fabricBlue: { color: 0x5b7285, roughness: 0.96, metalness: 0, texture: 'fabric' },
  concrete: { color: 0x9a9992, roughness: 0.92, metalness: 0 },
  tile: { color: 0xd9dcd7, roughness: 0.35, metalness: 0.02 },
  terrazzo: { color: 0xc9c6bd, roughness: 0.5, metalness: 0 },
  vinyl: { color: 0xb9b4a6, roughness: 0.62, metalness: 0 },
  plant: { color: 0x3f6b3a, roughness: 0.85, metalness: 0 },
  paper: { color: 0xf2efe6, roughness: 0.9, metalness: 0 },
  lightPanel: { color: 0xfaf7ef, roughness: 0.4, metalness: 0, emissive: 0xfff0d2 }
});

/** Katalogda tanımlı olmayan (tema renkleriyle kurulan) anahtarlar. */
export const CATALOG_EXEMPT = Object.freeze([
  'accent', 'asphalt', 'ceiling', 'facade', 'grass', 'roof', 'rug', 'rugAccent',
  'sill', 'soil', 'stairRiser', 'stairTread', 'stone', 'trim', 'wall', 'wallAccent',
  'wallAccentWarm', 'wallDark', 'kitSolid', 'kitMetal', 'kitGlass', 'kitEmissive'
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
