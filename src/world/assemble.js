/**
 * DÜNYA MONTAJI — plan + mimari + mobilya tek bir tüketilebilir dünyada birleşir.
 *
 * Çıktı:
 *  - parts: dünya koordinatında görsel parçalar (yaw = mobilya dönüşü)
 *  - colliders: mimari + mobilya çarpışma kutuları
 *  - walkables: yürüme yüzeyleri
 *  - lights: ışık tanımları
 *  - signs / layout / stats
 *
 * Aynı fonksiyon hem sahne kurucusu hem fizik hem testler tarafından kullanılır;
 * böylece "görünen" ile "çarpışan" dünya tek kaynaktan üretilir.
 */

import { buildArchitecture } from './architecture.js';
import { buildFurnitureLayout } from './furniture-layout.js';
import { buildFurnitureItem, mountLiftFor } from './furniture.js';
import { hasKitModel } from './kit.js';

function rotateOffset(x, z, yaw) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: x * cos + z * sin, z: -x * sin + z * cos };
}

/** Eksen hizalı ayak izi (dönüşü hesaba katar). */
export function itemBounds(item, elevation) {
  const yaw = item.rotY || 0;
  const cos = Math.abs(Math.cos(yaw));
  const sin = Math.abs(Math.sin(yaw));
  const halfX = (cos * item.w + sin * item.d) / 2;
  const halfZ = (sin * item.w + cos * item.d) / 2;
  return {
    minX: item.x - halfX,
    maxX: item.x + halfX,
    minZ: item.z - halfZ,
    maxZ: item.z + halfZ,
    minY: elevation,
    maxY: elevation + (item.h || 0)
  };
}

export function assembleWorld(plan, options = {}) {
  const kitEnabled = options.kit !== false;
  const architecture = buildArchitecture(plan);
  const layout = buildFurnitureLayout(plan);
  const floorById = new Map(plan.floors.map((floor) => [floor.id, floor]));

  const parts = architecture.parts.map((part) => ({ ...part, yaw: 0, floorId: null, roomId: null }));
  const colliders = architecture.colliders.map((c) => ({ ...c }));
  const furnitureParts = [];
  const stats = {
    architectureParts: architecture.parts.length,
    furnitureItems: layout.items.length,
    furnitureParts: 0,
    furnitureColliders: 0,
    unlit: 0,
    kitItems: 0
  };

  const kitPlacements = [];

  for (const item of layout.items) {
    const floor = floorById.get(item.floorId);
    const elevation = floor ? floor.elevation : 0;

    // Kit nesnesi (Tur C): parçalar primitif hatta değil, kendi geometrisiyle
    // instancing hattında çizilir. Çarpışma kutusu aynı ölçüden üretilir.
    if (kitEnabled && !item.mount && hasKitModel(item.type)) {
      kitPlacements.push({
        id: item.id,
        type: item.type,
        x: item.x,
        z: item.z,
        elevation,
        rotY: item.rotY || 0,
        w: item.w,
        d: item.d,
        h: item.h,
        floorId: item.floorId,
        roomId: item.roomId
      });
      const kitSolid = item.solid !== false && item.h > 0.25;
      if (kitSolid) {
        const bounds = itemBounds(item, elevation);
        colliders.push({
          minX: bounds.minX, maxX: bounds.maxX,
          minY: bounds.minY, maxY: bounds.maxY,
          minZ: bounds.minZ, maxZ: bounds.maxZ,
          tag: `furniture:${item.id}`,
          floorId: item.floorId,
          roomId: item.roomId
        });
        stats.furnitureColliders += 1;
      }
      stats.kitItems += 1;
      continue;
    }

    const built = buildFurnitureItem(item);
    if (built.unknown) stats.unlit += 1;

    // Duvara asılan eşya zeminde durmaz: tür başına montaj yüksekliği eklenir.
    const lift = item.lift ?? (item.mount ? mountLiftFor(item.type) : 0);
    for (const part of built.parts) {
      const local = rotateOffset(part.c[0], part.c[2], item.rotY || 0);
      furnitureParts.push({
        ...part,
        c: [item.x + local.x, elevation + lift + part.c[1], item.z + local.z],
        yaw: item.rotY || 0,
        rot: part.rot || null,
        floorId: item.floorId,
        roomId: item.roomId,
        entityId: item.id,
        entityType: 'furniture',
        mount: Boolean(item.mount),
        lift
      });
    }
    stats.furnitureParts += built.parts.length;

    const solid = item.solid !== false && !built.noCollide;
    if (solid && item.h > 0.25) {
      const b = itemBounds(item, elevation);
      colliders.push({
        minX: b.minX, maxX: b.maxX,
        minY: b.minY, maxY: b.maxY,
        minZ: b.minZ, maxZ: b.maxZ,
        tag: `furniture:${item.id}`,
        floorId: item.floorId,
        roomId: item.roomId
      });
      stats.furnitureColliders += 1;
    }
  }

  const allParts = [...parts, ...furnitureParts];
  stats.totalParts = allParts.length;
  stats.kitPlacements = kitPlacements.length;

  return {
    plan,
    architecture,
    layout,
    parts: allParts,
    kitPlacements,
    colliders,
    walkables: architecture.walkables,
    lights: architecture.lights,
    signs: architecture.signs,
    roof: architecture.roof,
    stats
  };
}
