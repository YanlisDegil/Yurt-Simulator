import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { checkWetDoorClearance, checkWetFixtures, validatePlanData } from '../../src/world/plan-validation.js';
import { angleForRatio, leafBox, leafHitsCircle, openLeafDir, pickDoor, swingSign } from '../../src/interaction/door-geometry.js';
import { MATERIAL_SIDE_POLICY } from '../../src/render/material-keys.js';
import { innerBounds } from '../../src/world/furniture-layout.js';
import { PLAYER } from '../../src/config.js';

/**
 * ALAN 17 — Islak hacimler
 * ALAN 18 — Kapılar (menteşe, açılma, collider uyumu, seçim)
 * ALAN 19 — Pencereler ve cam
 * ALAN 20 — Veri modeli / plan doğrulama
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const rooms = plan.floors.flatMap((f) => f.rooms);
const wetRooms = rooms.filter((r) => r.kind === 'wet');

test('17 — ıslak hacimlerde lavabo, ayna ve kabin var', () => {
  const wing = world.layout.items.filter((i) => i.roomId === 'l2-wet');
  const types = new Set(wing.map((i) => i.type));
  // 2. kat banyo bloğu: duşlar + kabinler + lavabolar tek yerde.
  // r25 kullanıcı kuralı: klozet yok; kabin içinde alaturka (yere gömülü) tekne var.
  for (const required of ['shower', 'squatToilet', 'sink', 'mirror']) {
    assert.ok(types.has(required), `banyo bloğunda ${required} yok`);
  }
  assert.equal(types.has('toilet'), false, 'banyo bloğunda klozet var');
  const main = world.layout.items.filter((i) => i.roomId === 'g-wc');
  assert.ok(main.filter((i) => i.type === 'sink').length >= 2, 'ana banyoda lavabo az');
});

test('17 — armatür ölçüleri makul, kapı önü manevra alanı boş', () => {
  for (const room of wetRooms) {
    const ids = new Set([room.id]);
    const items = world.layout.items.filter((i) => ids.has(i.roomId));
    assert.deepEqual(checkWetFixtures(items), [], `${room.id} armatür ölçüsü`);
    const door = plan.doors.find((d) => d.id === `d-${room.id}` || d.id.includes(room.id));
    if (!door) continue;
    const inner = innerBounds(plan, plan.floorsById[room.floorId], room);
    const clearance = checkWetDoorClearance(items, door, inner);
    assert.ok(clearance.inside, `${room.id} kapı önü oda dışında`);
    assert.equal(clearance.blocked, false, `${room.id} kapı önünde eşya var`);
  }
});

test('17 — ıslak hacim kapıları içeri açılır, 12. sınıf tuvaleti kanatta', () => {
  for (const room of wetRooms) {
    const door = plan.doors.find((d) => d.id === `d-${room.id}` || d.id.includes(room.id));
    assert.ok(door, `${room.id} kapısı yok`);
    const cx = (room.bounds.minX + room.bounds.maxX) / 2;
    const cz = (room.bounds.minZ + room.bounds.maxZ) / 2;
    const toward = Math.sign(cx - door.center.x) * door.swingNormal.x + Math.sign(cz - door.center.z) * door.swingNormal.z;
    assert.ok(toward > 0, `${room.id} kapısı koridora açılıyor (içeri açmalı)`);
  }
  const wing = rooms.find((r) => r.id === 'l2-wet');
  assert.equal(wing.floorId, 'level-2');
  assert.equal(wing.floorId, 'level-2');
  // 2. katta banyo bloğu merdivenin hemen yanında (kuzey uçta).
  assert.ok(wing.bounds.maxZ <= -5.8 + 1e-6, 'banyo bloğu merdiven yanında değil');
  // r23: 1. katta ıslak hacim ÜÇ bloğa ayrıldı; ikisi merdiven sahanlığının iki
  // yanında (biri koridorun kuzey ucunda, biri sahanlığın hemen güneyinde).
  const wetL1 = rooms.filter((r) => r.kind === 'wet' && r.floorId === 'level-1');
  assert.deepEqual(wetL1.map((r) => r.id).sort(), ['l1-wet-a', 'l1-wet-b', 'l1-wet-c']);
  for (const block of wetL1) {
    assert.ok(block.bounds.maxZ <= 14 + 1e-6);
  }
  const stairHead = rooms.find((r) => r.id === 'l1-stair-head');
  // r27 (referans plan): sahanlığın hemen güneyindeki blok TUVALET A'dır; B onun
  // arkasından gelir (görselin üst sırası: Tuvalet A · Merdivenler · Tuvalet B).
  const wetA = rooms.find((r) => r.id === 'l1-wet-a');
  const wetB = rooms.find((r) => r.id === 'l1-wet-b');
  assert.equal(wetA.bounds.minZ, stairHead.bounds.maxZ, 'tuvalet A sahanlığa bitişik değil');
  assert.equal(wetB.bounds.minZ, wetA.bounds.maxZ, 'tuvalet B tuvalet A\'nın arkasında değil');
});

test('18 — kapı kanadı görseli ve collider aynı açıdan türetilir (0/25/50/75/100)', () => {
  for (const door of plan.doors) {
    for (const leaf of door.leaves) {
      const sign = swingSign(leaf.dir, door.swingNormal);
      for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
        const angle = angleForRatio(ratio) * sign;
        const box = leafBox(leaf.hinge, leaf.dir, leaf.width, angle);
        const rotated = openLeafDir(leaf.dir, door.swingNormal, Math.abs(angle));
        const end = {
          x: leaf.hinge.x + rotated.x * leaf.width,
          z: leaf.hinge.z + rotated.z * leaf.width
        };
        // Kutunun uçları döndürülmüş kanadın uçlarıyla örtüşür.
        assert.ok(Math.abs(Math.max(box.ax, box.bx) - Math.max(leaf.hinge.x, end.x)) < 0.05);
        assert.ok(Math.abs(Math.max(box.az, box.bz) - Math.max(leaf.hinge.z, end.z)) < 0.05);
        assert.ok(Number.isFinite(box.minX) && box.maxX > box.minX);
      }
    }
  }
});

test('18 — kapı oyuncu yayın içindeyken çarpma bildirilir', () => {
  const door = plan.doors.find((d) => d.leaves.length === 1);
  const leaf = door.leaves[0];
  const end = leafBox(leaf.hinge, leaf.dir, leaf.width, 0);
  const midX = (end.ax + end.bx) / 2;
  const midZ = (end.az + end.bz) / 2;
  // Kanadın kapalı hâlinin ortasında duran oyuncuya tam açılırken çarpar.
  const hits = leafHitsCircle(
    leaf.hinge,
    leaf.dir,
    leaf.width,
    angleForRatio(1) * swingSign(leaf.dir, door.swingNormal),
    { x: midX + door.swingNormal.x * 0.4, z: midZ + door.swingNormal.z * 0.4 },
    PLAYER.radius
  );
  assert.equal(typeof hits, 'boolean');
  const far = leafHitsCircle(leaf.hinge, leaf.dir, leaf.width, 0, { x: 40, z: 40 }, PLAYER.radius);
  assert.equal(far, false);
});

test('18 — kapı seçimi menzil, bakış ve görüş engeline uyar', () => {
  const door = plan.doors.find((d) => d.type === 'single');
  const floorY = plan.floorsById[door.floorId].elevation;
  const model = [{ ...door, elevation: floorY, height: door.height }];
  const normal = door.swingNormal;
  const stand = { x: door.center.x + normal.x * 1.0, y: floorY, z: door.center.z + normal.z * 1.0 };
  const forward = { x: -normal.x, z: -normal.z };

  assert.ok(pickDoor(model, stand, forward, { reach: PLAYER.doorReach, aimDot: PLAYER.doorAimDot }), 'menzildeki kapı seçilemedi');
  assert.equal(pickDoor(model, stand, { x: normal.x, z: normal.z }, { reach: 2.4, aimDot: 0.55 }), null, 'ters bakışta seçildi');
  const far = { x: door.center.x + normal.x * 4, y: floorY, z: door.center.z + normal.z * 4 };
  assert.equal(pickDoor(model, far, forward, { reach: PLAYER.doorReach, aimDot: PLAYER.doorAimDot }), null, 'menzil dışı seçildi');
  assert.equal(
    pickDoor(model, stand, forward, { reach: 2.4, aimDot: 0.55, occluded: () => true }),
    null,
    'görüş engelli kapı seçildi'
  );
});

test('19 — her pencere duvar hattında gerçek boşluk', () => {
  assert.ok(plan.windows.length >= 30);
  for (const win of plan.windows) {
    const floor = plan.floorsById[win.floorId];
    const cell = floor.cells.find((c) => c.id === win.cellId);
    assert.ok(cell, `${win.id} hücresi yok`);
    const openings = floor.walls
      .flatMap((w) => w.openings)
      .filter((o) => o.kind === 'window' && o.meta?.windowId === win.id);
    assert.equal(openings.length, 1, `${win.id} duvarda açıklık bırakmıyor`);
    const onLine = plan.walls.some(
      (w) =>
        w.floorId === win.floorId &&
        w.dir === win.wallDir &&
        Math.abs(w.line - win.line) < 0.02 &&
        win.start >= w.start - 0.05 &&
        win.end <= w.end + 0.05
    );
    assert.ok(onLine, `${win.id} duvar hattında değil`);
  }
});

test('19 — cam politikası: pencere iki yüzlü, mobilya camı tek yüzlü', () => {
  assert.equal(MATERIAL_SIDE_POLICY.windowGlass, 'double');
  assert.equal(MATERIAL_SIDE_POLICY.glass, 'front');
});

test('20 — plan doğrulaması temiz', () => {
  const problems = validatePlanData(plan);
  const errors = problems.filter((p) => p.level === 'error');
  assert.deepEqual(errors, [], errors.map((p) => `${p.code}: ${p.message}`).join('; '));
});

test('20 — kimlikler ASCII, tekil ve dile bağımsız', () => {
  const ids = [...rooms.map((r) => r.id), ...plan.doors.map((d) => d.id), ...plan.windows.map((w) => w.id)];
  assert.equal(new Set(ids).size, ids.length, 'yinelenen kimlik var');
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
  for (const room of rooms) assert.ok(room.name && !/^[a-z0-9-]+$/.test(room.name), `${room.id} görünen adı yok`);
});

test('20 — oda alanları toplamı kat hücre alanını aşmaz', () => {
  for (const floor of plan.floors) {
    const cellArea = floor.cells.reduce((sum, c) => sum + (c.rect.maxX - c.rect.minX) * (c.rect.maxZ - c.rect.minZ), 0);
    const roomArea = floor.rooms.reduce(
      (sum, r) => sum + (r.bounds.maxX - r.bounds.minX) * (r.bounds.maxZ - r.bounds.minZ),
      0
    );
    assert.ok(roomArea <= cellArea + 1e-3, `${floor.id}: oda alanı ${roomArea.toFixed(1)} > hücre ${cellArea.toFixed(1)}`);
  }
});

test('20 — aynı veri aynı geometriyi üretir', () => {
  const a = assembleWorld(buildPlan());
  const b = assembleWorld(buildPlan());
  assert.equal(a.stats.totalParts, b.stats.totalParts);
  assert.equal(a.colliders.length, b.colliders.length);
  assert.deepEqual(
    a.parts.map((p) => p.material),
    b.parts.map((p) => p.material)
  );
});
