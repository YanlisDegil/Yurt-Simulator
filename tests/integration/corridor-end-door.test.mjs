import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { pickDoor, leafBox, swingSign } from '../../src/interaction/door-geometry.js';
import { PLAYER } from '../../src/config.js';

/**
 * r25/r27 — KORİDORUN SONU KAPIYLA BİTER (kullanıcı kuralı, kesin mimari gereksinim)
 *
 * r27: 1. katta kapının arkasındaki alan artık **Tuvalet Holü** (`l1-wet-c`) —
 * kullanıcı düzeltmesi: "mescit holü değil, tuvalet holü olacaktı".
 *
 * Kural: koridorun uzun eksenini takip eden oyuncu, koridorun TAM BİTTİĞİ duvarda
 * **karşıdan görünen** bir kapıyla karşılaşır. O duvarda pencere olmaz; kapı yan
 * duvara konmaz; kapının arkasında gerçek (geçilebilir) bir alan bulunur.
 *
 * Bu dosya kuralı geometri, çarpışma ve etkileşim üçlüsünde birlikte doğrular.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });

/** Ana koridorlar (zemin, 1, 2 ve bodrum). */
const CORRIDORS = [
  { floorId: 'basement', roomId: 'b-corridor', beyond: 'b-open' },
  { floorId: 'ground', roomId: 'g-corridor', beyond: 'g-vestibule' },
  { floorId: 'level-1', roomId: 'level-1-corridor', beyond: 'l1-wet-c' },
  { floorId: 'level-2', roomId: 'level-2-corridor', beyond: 'l2-depot' }
];

function corridorOf(floorId, roomId) {
  const floor = plan.floorsById[floorId];
  const room = floor.rooms.find((entry) => entry.id === roomId);
  assert.ok(room, `${floorId}: ${roomId} yok`);
  return { floor, room };
}

test('r25 — her koridorun bitiş duvarında, koridor ekseninde ORTALANMIŞ kapı var', () => {
  for (const spec of CORRIDORS) {
    const { floor, room } = corridorOf(spec.floorId, spec.roomId);
    const endZ = room.bounds.maxZ;
    const centerX = (room.bounds.minX + room.bounds.maxX) / 2;

    // Bitiş duvarı koridora DİK olmalı: duvar yönü 'x' (kapı ±Z'ye bakar).
    const endDoors = floor.doors.filter(
      (door) =>
        door.wallDir === 'x' &&
        Math.abs(door.line - endZ) < 1e-6 &&
        door.openingStart <= centerX &&
        door.openingEnd >= centerX
    );
    assert.equal(endDoors.length, 1, `${spec.floorId}: koridor sonunda tek kapı yok (${endDoors.length})`);
    const door = endDoors[0];
    assert.ok(Math.abs(door.center.x - centerX) < 0.06, `${spec.floorId}: kapı koridor ekseninde değil (${door.center.x.toFixed(2)} / ${centerX.toFixed(2)})`);
    assert.ok(Math.abs(door.center.z - endZ) < 1e-6, `${spec.floorId}: kapı bitiş duvarında değil`);
    // Kapı yan duvarda OLMAMALI: yan duvarlar 'z' yönündedir ve x = ±1.15'te.
    assert.notEqual(door.wallDir, 'z', `${spec.floorId}: kapı yan duvara yerleşmiş`);
    // Açıklık koridordan geniş olamaz; yürüme alanını kapatmaz.
    const corridorWidth = room.bounds.maxX - room.bounds.minX;
    assert.ok(door.width >= 0.95 && door.width <= corridorWidth - 0.3, `${spec.floorId}: kapı genişliği ${door.width}`);

    // Bitiş duvarında PENCERE olmamalı.
    const endWindows = floor.windows.filter(
      (win) => win.wallDir === 'x' && Math.abs(win.line - endZ) < 1e-6 && win.start <= centerX && win.end >= centerX
    );
    assert.deepEqual(endWindows.map((win) => win.id), [], `${spec.floorId}: koridor sonunda pencere var`);
  }
});

test('r25 — kapının arkasında gerçek bir oda var ve odaya geçilebiliyor', () => {
  for (const spec of CORRIDORS) {
    const { floor, room } = corridorOf(spec.floorId, spec.roomId);
    const endZ = room.bounds.maxZ;
    const centerX = (room.bounds.minX + room.bounds.maxX) / 2;
    const beyond = floor.rooms.find((entry) => entry.id === spec.beyond);
    assert.ok(beyond, `${spec.floorId}: kapının arkasında oda yok`);
    // Odanın duvara dayanan HÜCRESİ olmalı (oda birden çok hücreden oluşabilir).
    const cellAtDoor = floor.cells.find(
      (entry) =>
        entry.roomId === spec.beyond &&
        Math.abs(entry.rect.minZ - endZ) < 1e-6 &&
        entry.rect.minX <= centerX &&
        entry.rect.maxX >= centerX
    );
    assert.ok(cellAtDoor, `${spec.floorId}: oda kapı duvarından başlamıyor`);
    assert.ok(beyond.bounds.minX <= centerX && beyond.bounds.maxX >= centerX, `${spec.floorId}: oda kapının karşısında değil`);
    // Odanın döşemesi var (sahte duvar/boşluk değil).
    const slabs = floor.slabs.filter((slab) => slab.roomId === spec.beyond);
    assert.ok(slabs.length > 0, `${spec.floorId}: kapının arkasındaki odada döşeme yok`);
  }
});

test('r25 — oyuncu kapıya kadar yürüyebilir, kapıdan sonraki alan da yürünebilir', () => {
  for (const spec of CORRIDORS) {
    const { floor, room } = corridorOf(spec.floorId, spec.roomId);
    const y = floor.elevation;
    const centerX = (room.bounds.minX + room.bounds.maxX) / 2;
    // Koridor ekseni boyunca 0.5 m adımlarla: hiçbir engel yok.
    for (let z = room.bounds.minZ + 0.8; z <= room.bounds.maxZ - 0.75; z += 0.5) {
      assert.ok(
        physics.isFree(centerX, y, z, PLAYER.radius, PLAYER.height),
        `${spec.floorId}: koridorda (${centerX.toFixed(2)}, ${z.toFixed(2)}) yürünemiyor`
      );
    }
    // Kapının hemen önünde durma noktası boş.
    assert.ok(
      physics.isFree(centerX, y, room.bounds.maxZ - 1.1, PLAYER.radius, PLAYER.height),
      `${spec.floorId}: kapı önünde durulamıyor`
    );
    // Kapının arkası da boş (gerçek geçiş).
    assert.ok(
      physics.isFree(centerX, y, room.bounds.maxZ + 1.2, PLAYER.radius, PLAYER.height),
      `${spec.floorId}: kapının arkası geçilemiyor`
    );
  }
});

test('r25 — E tuşu koridor sonundaki kapıyı hedef alır ve kapalıyken geçit kapalıdır', () => {
  for (const spec of CORRIDORS) {
    const { floor, room } = corridorOf(spec.floorId, spec.roomId);
    const centerX = (room.bounds.minX + room.bounds.maxX) / 2;
    const list = floor.doors.map((door) => ({ ...door, elevation: floor.elevation }));
    const stand = { x: centerX, y: floor.elevation + PLAYER.eyeHeight, z: room.bounds.maxZ - 1.25 };
    const forward = { x: 0, y: 0, z: 1 };
    const picked = pickDoor(list, stand, forward, { reach: PLAYER.doorReach, aimDot: PLAYER.doorAimDot });
    assert.ok(picked, `${spec.floorId}: koridor sonundaki kapı hedeflenemiyor`);
    assert.ok(Math.abs(picked.center.z - room.bounds.maxZ) < 1e-6, `${spec.floorId}: hedeflenen kapı bitiş duvarında değil`);
    // Kapalıyken geçit kapalı, açıkken geçit açık: kanat çarpışma kutusu
    // (oyun içi `setDynamicBox` ile aynı hesap) merkez hattı kesiyor mu?
    const leaf = picked.leaves[0];
    const sign = swingSign(leaf.dir, picked.swingNormal);
    const openAngle = (Math.PI / 2) * 0.96;
    const closedBox = leafBox(leaf.hinge, leaf.dir, leaf.width, 0);
    const openBox = leafBox(leaf.hinge, leaf.dir, leaf.width, openAngle * sign);
    const centerPoint = { x: centerX, z: room.bounds.maxZ };
    const inBox = (box) =>
      centerPoint.x > box.minX - 0.02 &&
      centerPoint.x < box.maxX + 0.02 &&
      centerPoint.z > box.minZ - 0.02 &&
      centerPoint.z < box.maxZ + 0.02;
    assert.ok(inBox(closedBox), `${spec.floorId}: kapalı kanat geçişi kesmiyor`);
    assert.equal(inBox(openBox), false, `${spec.floorId}: açık kanat hâlâ geçişi kesiyor`);
  }
});

test('r25 — kapı görsel modeli ile çarpışma alanı aynı ölçüde', () => {
  for (const spec of CORRIDORS) {
    const { floor, room } = corridorOf(spec.floorId, spec.roomId);
    const endZ = room.bounds.maxZ;
    const centerX = (room.bounds.minX + room.bounds.maxX) / 2;
    const door = floor.doors.find(
      (entry) => entry.wallDir === 'x' && Math.abs(entry.line - endZ) < 1e-6 && entry.openingStart <= centerX && entry.openingEnd >= centerX
    );
    assert.ok(door, `${spec.floorId}: kapı yok`);
    // Açıklık genişliği == kapı genişliği == kanat(lar) toplamı.
    const openingWidth = door.openingEnd - door.openingStart;
    assert.ok(Math.abs(openingWidth - door.width) < 1e-6, `${spec.floorId}: açıklık ${openingWidth.toFixed(3)} ≠ kapı ${door.width}`);
    assert.ok(door.leaves.length >= 1, `${spec.floorId}: kanat yok`);
    // Kanat, açıklığın içinde kalır (menteşe + genişlik).
    for (const leaf of door.leaves) {
      const minX = Math.min(leaf.hinge.x, leaf.hinge.x + leaf.dir.x * leaf.width);
      const maxX = Math.max(leaf.hinge.x, leaf.hinge.x + leaf.dir.x * leaf.width);
      assert.ok(minX >= door.openingStart - 0.02 && maxX <= door.openingEnd + 0.02, `${spec.floorId}: kanat açıklığın dışına çıkıyor`);
      assert.ok(Math.abs(leaf.hinge.z - endZ) < 0.02, `${spec.floorId}: menteşe duvar düzleminde değil`);
    }
    // Etiket boş değil (oyuncu ne açtığını görsün).
    assert.ok(door.label && door.label.length > 1, `${spec.floorId}: kapı etiketi yok`);
  }
});
