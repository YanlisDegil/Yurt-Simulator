/**
 * KONUM ÇÖZÜMLEYİCİ — verilen (x, y, z) için kat ve oda kimliği.
 *
 * Test gereksinimleri:
 *  - Aynı X/Z, farklı kat → farklı kat kimliği (FLOOR-001).
 *  - Oda adları Türkçe, kimlikler dilden bağımsız (ID'ler `g-corridor` gibi).
 *  - Bilinmeyen noktada `null` döner; uydurma oda adı üretilmez.
 */

export function createLocator(plan) {
  const floors = plan.floors;

  function floorAtHeight(y) {
    for (const floor of floors) {
      if (y >= floor.elevation - 0.6 && y < floor.elevation + floor.height) return floor;
    }
    return null;
  }

  function floorById(id) {
    return floors.find((f) => f.id === id) || null;
  }

  function roomAt(x, z, floorId) {
    const floor = floorById(floorId);
    if (!floor) return null;
    let best = null;
    let bestArea = Infinity;
    for (const room of floor.rooms) {
      for (const r of room.rects) {
        if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
        const area = (r.maxX - r.minX) * (r.maxZ - r.minZ);
        if (area < bestArea) {
          best = room;
          bestArea = area;
        }
      }
    }
    return best;
  }

  /**
   * Tam konum çözümü. `feetY` ayak yüksekliğidir (kat yüksekliği ile karşılaştırılır).
   */
  const site = plan.site;
  const margin = 0.35;

  function insideSite(x, z) {
    return x >= site.xMin - margin && x <= site.xMax + margin && z >= site.zMin - margin && z <= site.zMax + margin;
  }

  function locate(x, feetY, z) {
    if (!insideSite(x, z)) {
      return { floorId: null, floorLabel: null, room: null, roomName: null };
    }
    const floor = floorAtHeight(feetY + 0.4);
    if (!floor) return { floorId: null, floorLabel: null, room: null, roomName: null };
    const room = roomAt(x, z, floor.id);
    return {
      floorId: floor.id,
      floorLabel: floor.label,
      floorShortLabel: floor.shortLabel,
      room,
      roomName: room ? (room.name || room.detail || room.id) : null
    };
  }

  /** HUD için kısa metin: "1. Kat · Oda 103" */
  function describe(x, feetY, z) {
    const at = locate(x, feetY, z);
    if (!at.floorId) return 'Bina dışı';
    const roomLabel = at.room ? at.room.name : 'Koridor / boşluk';
    return `${at.floorLabel} · ${roomLabel}`;
  }

  return { floorAtHeight, floorById, roomAt, locate, describe, floors };
}
