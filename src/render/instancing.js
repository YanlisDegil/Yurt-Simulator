/**
 * INSTANCING GRUPLAMA — parçaları kat + sektör bazlı öbeklere ayırır (YS-05-11).
 *
 * Eski davranış: tek anahtar `kind|mat|shadow` idi; dört katın parçaları aynı
 * InstancedMesh içinde toplanıyordu. Kamera bir kattayken diğer katların
 * instance'ları da GPU'ya gidiyordu (bounding sphere tüm binayı kapsıyordu).
 *
 * Yeni davranış: anahtar `kat|sektör|kind|mat|shadow`. Böylece frustum culling
 * gerçekten iş yapar. Öbek sayısı bütçeyi aşarsa sektör düşürülür (kat bazına
 * iner), hâlâ aşarsa eski davranışa dönülür — mobilde draw-call patlaması olmaz.
 *
 * Saf modül: Three.js/DOM yok → Node'da test edilir.
 */

export const SECTOR_SIZE = 9.4; // metre; bina 28 m uzunluğunda → ~4 sektör

/** Verilen yükseklik için kat kimliği (kat aralığı: [kot - 0.45, kot + yükseklik)). */
export function floorIdForY(floors, y) {
  let fallback = floors[0]?.id ?? 'ground';
  for (const floor of floors) {
    if (y >= floor.elevation - 0.45 && y < floor.elevation + floor.height) return floor.id;
    if (y >= floor.elevation) fallback = floor.id;
  }
  return fallback;
}

export function sectorForZ(z, size = SECTOR_SIZE) {
  if (!Number.isFinite(z)) return 0;
  return Math.floor(z / size);
}

export function partBucketKey(part, floors, { sectors = true, sectorSize = SECTOR_SIZE } = {}) {
  const kind = part.kind || 'box';
  const mat = part.mat || 'wall';
  const shadow = part.shadow || 'both';
  const floorId = part.floorId || floorIdForY(floors, part.c?.[1] ?? 0);
  if (!sectors) return `${floorId}|${kind}|${mat}|${shadow}`;
  const sector = sectorForZ(part.c?.[2] ?? 0, sectorSize);
  return `${floorId}|${sector}|${kind}|${mat}|${shadow}`;
}

/**
 * Parçaları öbeklere ayırır.
 * @param {Array} parts world.parts
 * @param {Array} floors plan.floors
 * @param {{maxBuckets?: number, sectors?: boolean}} options
 * @returns {{buckets: Map<string,{kind:string,mat:string,shadow:string,floorId:string,sector:number|null,parts:Array}>, granularity:'sector'|'floor'|'global', truncated:boolean}}
 */
export function groupPartsIntoBuckets(parts, floors, { maxBuckets = 220, sectors = true, sectorSize = SECTOR_SIZE } = {}) {
  function build(useSectors) {
    const buckets = new Map();
    for (const part of parts) {
      const key = partBucketKey(part, floors, { sectors: useSectors, sectorSize });
      let bucket = buckets.get(key);
      if (!bucket) {
        const [floorId, sectorToken] = key.split('|');
        bucket = {
          kind: part.kind || 'box',
          mat: part.mat || 'wall',
          shadow: part.shadow || 'both',
          floorId,
          sector: useSectors ? Number(sectorToken) : null,
          parts: []
        };
        buckets.set(key, bucket);
      }
      bucket.parts.push(part);
    }
    return buckets;
  }

  if (sectors) {
    const sectorBuckets = build(true);
    if (sectorBuckets.size <= maxBuckets) {
      return { buckets: sectorBuckets, granularity: 'sector', truncated: false };
    }
    const floorBuckets = build(false);
    if (floorBuckets.size <= maxBuckets) {
      return { buckets: floorBuckets, granularity: 'floor', truncated: true };
    }
    return { buckets: globalBuckets(parts), granularity: 'global', truncated: true };
  }

  const floorBuckets = build(false);
  if (floorBuckets.size <= maxBuckets) {
    return { buckets: floorBuckets, granularity: 'floor', truncated: false };
  }
  return { buckets: globalBuckets(parts), granularity: 'global', truncated: true };
}

/** Eski davranış: tek anahtar (kind|mat|shadow). */
export function globalBuckets(parts) {
  const buckets = new Map();
  for (const part of parts) {
    const key = `${part.kind || 'box'}|${part.mat || 'wall'}|${part.shadow || 'both'}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        kind: part.kind || 'box',
        mat: part.mat || 'wall',
        shadow: part.shadow || 'both',
        floorId: null,
        sector: null,
        parts: []
      };
      buckets.set(key, bucket);
    }
    bucket.parts.push(part);
  }
  return buckets;
}
