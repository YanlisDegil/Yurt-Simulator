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
import { fitDoorLeaf } from '../render/assets.js';
import { LEAF_THICKNESS, MAX_ANGLE, leafBox, leafHitsCircle, pickDoor, resolveBlockedSwing, swingSign } from './door-geometry.js';
import { PLAYER } from '../config.js';

const SPEED = 2.6; // saniyede açılan oran

export function createDoors({ plan, scene, materials, physics, assets = null }) {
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

  // CC0 kapı modelleri (r16): kanat geometrisi menteşe merkezli pişirilmiştir
  // (+X = serbest kenar, taban y=0). Yüklenemediyse kutu + tokmak kullanılır.
  const singleLeafAsset = assets?.available('doorSingle') ? 'doorSingle' : null;
  const doubleLeafAsset = assets?.available('doorDouble') ? 'doorDouble' : null;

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

      const isDouble = door.leaves.length > 1;
      const assetId = isDouble ? doubleLeafAsset : singleLeafAsset;
      const model = assetId ? assets.leaf(assetId, isDouble ? index : 0) : null;
      let mesh = null;
      let assetMeshes = null;

      if (model) {
        // Model kanadı: menteşe pivotun merkezinde, +X serbest kenara bakar.
        // 2.5/3 cm boşluk (reveal): kapı kasası ile kanat iç içe girmesin.
        const [sx, sy, sz] = fitDoorLeaf({ leafWidth: Math.max(0.4, leaf.width - 0.025), doorHeight: Math.max(1.6, door.height - 0.03) });
        const leafMeshes = [];
        for (const [key, geometry] of model.groups) {
          const part = new THREE.Mesh(geometry, model.materials.get(key));
          part.scale.set(sx, sy, sz);
          part.rotation.y = Math.atan2(leaf.dir.x, leaf.dir.z) - Math.PI / 2;
          part.castShadow = true;
          part.receiveShadow = true;
          part.userData = { assetId, entityType: 'door', entityId: door.id, leafIndex: index };
          pivot.add(part);
          leafMeshes.push(part);
        }
        mesh = leafMeshes[0] || null;
        assetMeshes = leafMeshes;
      } else {
        mesh = new THREE.Mesh(leafGeometry, materials.get(door.glass ? 'glass' : 'wood'));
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
      }

      group.add(pivot);
      return {
        pivot,
        mesh,
        assetMeshes,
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

  /**
   * Kapıyı aç/kapat. Engelde REDDETMEZ: kanat oyuncuya çarpacaksa animasyon
   * durur ve ters yöne döner (update içinde). Eski davranış, oyuncu kapının
   * önünde durduğu için neredeyse her kapıyı "açılamaz" yapıyordu.
   */
  function toggle(id) {
    const door = doors.find((d) => d.id === id);
    if (!door) return false;
    door.target = door.target > 0.5 ? 0 : 1;
    door.blockedSeconds = 0;
    return true;
  }

  /** Oyuncunun kapsülü kanadın verilen açıdaki gövdesine değiyor mu? */
  function leafHitsPlayer(door, angle, player) {
    const baseY = door.floor.elevation;
    if (player.y > baseY + door.height || player.y + 1.75 < baseY) return false;
    for (const leaf of door.leaves) {
      if (leafHitsCircle(leaf.hinge, leaf.dir, leaf.width, angle * leaf.sign, player, PLAYER.radius + 0.06)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Bakış doğrultusunda en yakın kapı. Menzil, bakış açısı ve görüş engeli
   * `pickDoor` içinde uygulanır; duvarın arkasındaki kapı seçilemez (ALAN 18).
   */
  function isOccluded(door, distance) {
    if (!physics || !distance) return false;
    const steps = Math.max(2, Math.ceil(distance / 0.25));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const x = lastPick.x + (door.center.x - lastPick.x) * t;
      const z = lastPick.z + (door.center.z - lastPick.z) * t;
      const y = door.floor.elevation + 1.1;
      const boxes = physics.boxesNear ? physics.boxesNear(x, x, z, z) : [];
      for (const box of boxes) {
        if (box.tag && box.tag.startsWith('door:')) continue;
        if (x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ && y > box.minY && y < box.maxY) {
          return true;
        }
      }
    }
    return false;
  }

  const lastPick = { x: 0, z: 0 };

  function pick(position, forward) {
    lastPick.x = position.x;
    lastPick.z = position.z;
    const door = pickDoor(
      doors.map((entry) => ({ ...entry, elevation: entry.floor.elevation })),
      position,
      forward,
      { reach: PLAYER.doorReach, aimDot: PLAYER.doorAimDot, occluded: isOccluded }
    );
    return door ? doors.find((entry) => entry.id === door.id) || null : null;
  }

  let blockedCount = 0;

  function update(dt, playerPosition) {
    blockedCount = 0;
    let moved = 0;
    for (const door of doors) {
      if (door.open === door.target) {
        door.blockedSeconds = 0;
        continue;
      }
      const step = SPEED * dt;
      const next = door.open < door.target
        ? Math.min(door.target, door.open + step)
        : Math.max(door.target, door.open - step);
      const nextAngle = next * MAX_ANGLE;
      if (playerPosition && leafHitsPlayer(door, nextAngle, playerPosition)) {
        // Kanat oyuncuya değecek: ilerlemeyi durdur, kısa süre sonra geri dön.
        door.blockedSeconds = (door.blockedSeconds || 0) + dt;
        blockedCount += 1;
        const resolved = resolveBlockedSwing(door.open, door.target, door.blockedSeconds);
        if (resolved.reversed) {
          door.target = resolved.target;
          door.blockedSeconds = 0;
        }
        continue;
      }
      door.blockedSeconds = 0;
      if (next === door.open) continue;
      door.open = next;
      door.angle = nextAngle;
      applyVisual(door);
      applyColliders(door);
      moved += 1;
    }
    return moved;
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
