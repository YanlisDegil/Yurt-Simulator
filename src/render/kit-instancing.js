/**
 * KİT ÖRNEKLEME — kit yerleşimlerini (nesne türü + ölçü + malzeme grubu +
 * kat + sektör) öbeklerine ayırır.
 *
 * Neden: kit nesnesi kendi geometrisini taşır; aynı geometriyi paylaşan tüm
 * yerleşimler tek `InstancedMesh` ile çizilir. Ölçüler birebir aynı olmadığında
 * (ör. 1.2 m ve 1.5 m masa) ayrı varyant açılır — böylece ölçek bozulmaz.
 *
 * Saf modül: Three.js yok, Node'da test edilir.
 */

import { KIT_TYPES } from '../world/kit.js';
import { floorIdForY, sectorForZ } from './instancing.js';

const kitSet = new Set(KIT_TYPES);

export function dimensionKey(placement) {
  const w = Math.round((placement.w ?? 0) * 100) / 100;
  const d = Math.round((placement.d ?? 0) * 100) / 100;
  const h = Math.round((placement.h ?? 0) * 100) / 100;
  return `${w.toFixed(2)}x${d.toFixed(2)}x${h.toFixed(2)}`;
}

export function isKitType(type) {
  return kitSet.has(type);
}

/**
 * @param {Array} placements world.kitPlacements
 * @param {Array} floors plan.floors
 * @param {{maxBuckets?: number, sectorSize?: number}} options
 * @returns {{buckets: Map<string, object>, variantCount: number, granularity: string}}
 */
export function groupKitPlacements(placements, floors, { maxBuckets = 120, sectorSize = 9.4 } = {}) {
  function build(useSectors) {
    const buckets = new Map();
    for (const placement of placements) {
      const floorId = placement.floorId || floorIdForY(floors, placement.elevation ?? 0);
      const sector = useSectors ? sectorForZ(placement.z ?? 0, sectorSize) : null;
      const variant = dimensionKey(placement);
      // Malzeme grubu yerleşim başına aynı: geometri parçalarından gelir.
      const key = `${placement.type}|${variant}|${floorId}|${sector ?? '-'}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          type: placement.type,
          variant,
          floorId,
          sector,
          placements: []
        };
        buckets.set(key, bucket);
      }
      bucket.placements.push(placement);
    }
    return buckets;
  }

  let buckets = build(true);
  let granularity = 'sector';
  if (buckets.size > maxBuckets) {
    buckets = build(false);
    granularity = 'floor';
  }
  if (buckets.size > maxBuckets) {
    // Son çare: sektör ve kat ayrımını bırak, tür başına tek öbek.
    const merged = new Map();
    for (const placement of placements) {
      const variant = dimensionKey(placement);
      const key = `${placement.type}|${variant}`;
      let bucket = merged.get(key);
      if (!bucket) {
        bucket = { type: placement.type, variant, floorId: null, sector: null, placements: [] };
        merged.set(key, bucket);
      }
      bucket.placements.push(placement);
    }
    return { buckets: merged, variantCount: merged.size, granularity: 'type' };
  }
  const variants = new Set([...buckets.values()].map((b) => `${b.type}|${b.variant}`));
  return { buckets, variantCount: variants.size, granularity };
}
