/**
 * KAPILAR — plandan üretilen kanatlar, animasyon ve çarpışma kutuları.
 *
 * Kurallar:
 *  - Kanat görseli ile çarpışma kutusu AYNI dönüşten hesaplanır (DOOR-004).
 *  - Açılırken oyuncu kanat yayının içindeyse animasyon durur (DOOR-002).
 *  - Aynı anda birden çok kapı bağımsız çalışır (DOOR-003).
 *  - Kapı yüzdesi 0/25/50/75/100 testlerine açık: `setOpen(doorId, ratio)`.
 */

import * as THREE from 'three';
import { LEAF_THICKNESS, MAX_ANGLE, leafBox, insideSwingZone, swingSign } from './door-geometry.js';

const SPEED = 2.6; // saniyede açılan oran

export function createDoors({ plan, scene, materials, physics }) {
  const group = new THREE.Group();
  group.name = 'doors';
  scene.add(group);

  const floorById = new Map(plan.floors.map((floor) => [floor.id, floor]));
  const doors = [];
  const geometries = [];

  const leafGeometry = new THREE.BoxGeometry(1, 1, 1);
  geometries.push(leafGeometry);
  const handleGeometry = new THREE.SphereGeometry(0.03, 10, 8);
  geometries.push(handleGeometry);

  for (const door of plan.doors) {
    if (door.type === 'passage' || !door.leaves?.length) continue;
    const floor = floorById.get(door.floorId);
    if (!floor) continue;
    const baseY = floor.elevation;

    const leaves = door.leaves.map((leaf, index) => {
      // Kanadın kapalı yönü ile açılma yönünü normalden türet.
      // dir ⟂ normal olduğu için nokta çarpımı sıfırdır; yönü XZ çapraz çarpımı verir:
      // sign = (dir × normal)_y. Bu, kanadı normalin gösterdiği tarafa doğru açar.
      const sign = swingSign(leaf.dir, door.swingNormal);
      const pivot = new THREE.Group();
      pivot.position.set(leaf.hinge.x, baseY, leaf.hinge.z);
      pivot.name = `door:${door.id}:${index}`;
      pivot.userData = {
        entityType: 'door',
        entityId: door.id,
        floorId: door.floorId,
        leafIndex: index
      };

      const mesh = new THREE.Mesh(leafGeometry, materials.get(door.glass ? 'glass' : 'wood'));
      mesh.scale.set(leaf.width, door.height, LEAF_THICKNESS);
      mesh.position.set(leaf.dir.x * leaf.width / 2, door.height / 2, leaf.dir.z * leaf.width / 2);
      mesh.rotation.y = Math.atan2(leaf.dir.x, leaf.dir.z) - Math.PI / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);

      const handle = new THREE.Mesh(handleGeometry, materials.get('metal'));
      handle.position.set(
        leaf.dir.x * leaf.width * 0.84,
        Math.min(1.05, door.height * 0.48),
        leaf.dir.z * leaf.width * 0.84
      );
      pivot.add(handle);

      group.add(pivot);
      return {
        pivot,
        mesh,
        hinge: leaf.hinge,
        dir: leaf.dir,
        width: leaf.width,
        sign,
        index,
        colliderId: `door:${door.id}:${index}`
      };
    });

    doors.push({
      id: door.id,
      label: door.label,
      floorId: door.floorId,
      floor,
      type: door.type,
      center: door.center,
      swingNormal: door.swingNormal,
      width: door.width,
      height: door.height,
      leaves,
      open: 0,
      target: 0,
      angle: 0
    });
  }

  function applyColliders(door) {
    for (const leaf of door.leaves) {
      const box = leafBox(leaf.hinge, leaf.dir, leaf.width, door.angle * leaf.sign);
      const baseY = door.floor.elevation;
      physics.setDynamicBox(leaf.colliderId, {
        minX: box.minX,
        maxX: box.maxX,
        minZ: box.minZ,
        maxZ: box.maxZ,
        minY: baseY,
        maxY: baseY + door.height,
        tag: leaf.colliderId
      });
    }
  }

  function applyVisual(door) {
    for (const leaf of door.leaves) {
      leaf.pivot.rotation.y = door.angle * leaf.sign;
    }
  }

  for (const door of doors) {
    applyVisual(door);
    applyColliders(door);
  }

  function setOpen(id, ratio) {
    const door = doors.find((d) => d.id === id);
    if (!door) return false;
    door.open = Math.max(0, Math.min(1, ratio));
    door.target = door.open;
    door.angle = door.open * MAX_ANGLE;
    applyVisual(door);
    applyColliders(door);
    return true;
  }

  function toggle(id, playerPosition) {
    const door = doors.find((d) => d.id === id);
    if (!door) return false;
    if (door.target > 0.5) {
      door.target = 0;
      return true;
    }
    if (playerPosition && blocksPlayer(door, playerPosition)) return false;
    door.target = 1;
    return true;
  }

  /** Oyuncu kanat yayının içinde mi? (açarken engel) */
  function blocksPlayer(door, player) {
    const baseY = door.floor.elevation;
    if (player.y > baseY + door.height || player.y + 1.75 < baseY) return false;
    return insideSwingZone(door.center, door.swingNormal, door.width, player);
  }

  /** Bakış doğrultusunda en yakın kapı (2.4 m). */
  function pick(position, forward) {
    let best = null;
    let bestScore = Infinity;
    for (const door of doors) {
      const baseY = door.floor.elevation;
      if (position.y > baseY + door.height + 0.4 || position.y < baseY - 1.2) continue;
      const dx = door.center.x - position.x;
      const dz = door.center.z - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 2.4) continue;
      const facing = (dx * forward.x + dz * forward.z) / (distance || 1);
      if (facing < 0.35) continue;
      const score = distance - facing * 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = door;
      }
    }
    return best;
  }

  let blockedCount = 0;

  function update(dt, playerPosition) {
    blockedCount = 0;
    for (const door of doors) {
      if (door.open === door.target) continue;
      const step = SPEED * dt;
      let next = door.open;
      if (door.open < door.target) {
        next = Math.min(door.target, door.open + step);
        if (playerPosition && door.angle < MAX_ANGLE * 0.98 && blocksPlayer(door, playerPosition)) {
          next = door.open;
          blockedCount += 1;
        }
      } else {
        next = Math.max(door.target, door.open - step);
      }
      if (next === door.open) continue;
      door.open = next;
      door.angle = door.open * MAX_ANGLE;
      applyVisual(door);
      applyColliders(door);
    }
  }

  function state() {
    return doors.map((door) => ({
      id: door.id,
      label: door.label,
      floorId: door.floorId,
      open: door.open,
      target: door.target,
      center: door.center
    }));
  }

  function dispose() {
    scene.remove(group);
    // Dinamik kapı kutuları fizik dünyasından kaldırılır; yoksa sahne yeniden
    // kurulduğunda eski (kapalı) kanatların kutuları havada kalır (YS-05-06).
    for (const door of doors) {
      for (const leaf of door.leaves) physics.setDynamicBox(leaf.colliderId, null);
    }
    for (const g of geometries) g.dispose();
    // Kanat materyalleri paylaşımlı kayıttan gelir; burada yalnızca geometri serbest bırakılır.
  }

  return {
    group,
    doors,
    update,
    toggle,
    setOpen,
    pick,
    state,
    dispose,
    get blockedCount() {
      return blockedCount;
    }
  };
}
