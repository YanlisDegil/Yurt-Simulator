import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { SPAWN } from '../../src/config.js';
import {
  auditFloorAccess,
  canReach,
  createWalkField,
  floorPortals,
  floodFrom,
  isBlocked,
  nearestWalkable,
  walkableAt,
} from '../../src/world/circulation.js';

/**
 * ALAN 05 — BİNA AYAK İZİ VE DOLAŞIM OMURGASI
 *
 * Bu testler, koridorun oda bölme çizgileriyle boydan boya kapanması gibi yapısal
 * hataları yakalar: her katta giriş/merdiven portalından bütün kapılara yürüyerek
 * ulaşılabilmelidir.
 */

const plan = buildPlan();
const world = assembleWorld(plan);

test('kat hücreleri çakışmaz ve her kapı bir hücre içinde', () => {
  for (const floor of plan.floors) {
    const rects = floor.cells.map((c) => c.rect);
    const x0 = Math.min(...rects.map((r) => r.minX));
    const x1 = Math.max(...rects.map((r) => r.maxX));
    const z0 = Math.min(...rects.map((r) => r.minZ));
    const z1 = Math.max(...rects.map((r) => r.maxZ));
    for (let x = x0 + 0.05; x < x1; x += 0.2) {
      for (let z = z0 + 0.05; z < z1; z += 0.2) {
        const hits = rects.filter((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ).length;
        assert.ok(hits <= 1, `${floor.id} (${x.toFixed(2)}, ${z.toFixed(2)}) çakışma ${hits}`);
      }
    }
    for (const door of plan.doors.filter((d) => d.floorId === floor.id)) {
      const off = 0.4;
      const side = {
        x: door.center.x + door.swingNormal.x * off,
        z: door.center.z + door.swingNormal.z * off
      };
      assert.ok(
        pointCell(floor, door.center.x, door.center.z) || pointCell(floor, side.x, side.z),
        `${floor.id} ${door.id}: kapı hiçbir hücreye oturmuyor`
      );
    }
  }
});

test('hiçbir duvar aynı hücrenin iki tarafını kapatmaz', () => {
  for (const floor of plan.floors) {
    for (const wall of floor.walls) {
      const samples = 6;
      for (let i = 1; i < samples; i += 1) {
        const at = wall.start + ((wall.end - wall.start) * i) / samples;
        const x = wall.dir === 'x' ? at : wall.line;
        const z = wall.dir === 'x' ? wall.line : at;
        const inside = floor.cells.filter(
          (c) => x >= c.rect.minX && x <= c.rect.maxX && z >= c.rect.minZ && z <= c.rect.maxZ
        );
        // Duvar çizgisinin tam üstündeki nokta 1–2 hücreye değebilir; duvarın
        // gerçekten iki farklı hücreyi ayırdığını iki yanını örnekleyerek doğrula.
        void inside;
        const off = (wall.thickness ?? 0.12) / 2 + 0.05;
        const sideA =
          wall.dir === 'x'
            ? pointCell(floor, x, z - off)
            : pointCell(floor, x - off, z);
        const sideB =
          wall.dir === 'x'
            ? pointCell(floor, x, z + off)
            : pointCell(floor, x + off, z);
        assert.notEqual(
          sideA,
          sideB,
          `${floor.id} ${wall.id}: duvarın iki yanı aynı hücre (${sideA}) — koridor kapanmış olabilir`
        );
      }
    }
  }
});

function pointCell(floor, x, z) {
  const cell = floor.cells.find((c) => x >= c.rect.minX && x <= c.rect.maxX && z >= c.rect.minZ && z <= c.rect.maxZ);
  return cell ? cell.id : null;
}

test('girişten her kata ve her kapıya kesintisiz yürüyüş var', () => {
  const entrance = { x: 0, z: 13.2 };
  for (const floor of plan.floors) {
    const result = auditFloorAccess(plan, floor.id, floor.id === 'ground' ? entrance : undefined);
    assert.deepEqual(result.problems, [], floor.id);
    assert.deepEqual(
      result.unreachable,
      [],
      `${floor.id}: ulaşılamayan hedefler ${result.unreachable.map((u) => u.id).join(', ')}`
    );
  }
});

test('koridor boyunca güneye yürüyüş engellenmiyor', () => {
  for (const floorId of ['ground', 'level-1', 'level-2', 'basement']) {
    const field = createWalkField(plan, floorId);
    // 2. katta koridor kısa biter (kullanıcı tarifi); diğer katlarda güneye kadar.
    const corridor = plan.floorsById[floorId].rooms.find((r) => r.kind === 'corridor' && r.id.endsWith('corridor'));
    const zEnd = floorId === 'basement' ? 7.5 : Math.min(13.6, corridor.bounds.maxZ - 0.7);
    const zStart = -5.4;
    for (let z = zStart; z <= zEnd; z += 0.2) {
      assert.ok(walkableAt(field, 0, z), `${floorId}: koridor (0, ${z.toFixed(1)}) kapalı`);
    }
  }
});

test('oyuncu doğduğu odadan kat merdivenine ulaşır', () => {
  const field = createWalkField(plan, SPAWN.floorId);
  assert.ok(field, 'spawn katı bulunamadı');
  const stair = plan.stairs.find((s) => s.lowerFloor === SPAWN.floorId || s.upperFloor === SPAWN.floorId);
  const portal = floorPortals(plan, SPAWN.floorId)[0];
  assert.ok(portal, 'katta merdiven portalı yok');
  const result = canReach(field, { x: SPAWN.position[0], z: SPAWN.position[2] }, portal);
  assert.equal(result.reachable, true, result.reason);
  void stair;
});

test('duvarlar kalınlık ve oyuncu payıyla kapatır', () => {
  const field = createWalkField(plan, 'level-1');
  // x = -1.15 koridor duvarı; 101 kapısı z 1.83–2.83, öğretmen kapısı 2.15–3.15
  // aralığını kaplar; kapı boşluğu olmayan z = 3.6 seçilir.
  assert.equal(isBlocked(field, -1.15, 3.6), true);
  assert.equal(isBlocked(field, 0, 3.6), false);
});

test('bilinmeyen kat ve bina dışı güvenli sonuç verir', () => {
  assert.equal(createWalkField(plan, 'level-9'), null);
  const field = createWalkField(plan, 'ground');
  assert.equal(canReach(field, { x: 0, z: 11 }, { x: 40, z: 40 }).reachable, false);
  assert.equal(nearestWalkable(field, 60, 60, 1.0), null);
  const flood = floodFrom(field, { x: 60, z: 60 });
  assert.equal(flood.count, 0);
});

test('yürünebilir alan katta gerçekçi büyüklükte', () => {
  for (const floor of plan.floors) {
    const field = createWalkField(plan, floor.id);
    const area = field.floor.cells.reduce(
      (sum, c) => sum + (c.rect.maxX - c.rect.minX) * (c.rect.maxZ - c.rect.minZ),
      0
    );
    const walkable = field.blocked.reduce((n, v) => n + (v === 0 ? 1 : 0), 0) * field.cell * field.cell;
    assert.ok(walkable > area * 0.35, `${floor.id}: yürünebilir ${walkable.toFixed(1)} m², alan ${area.toFixed(1)} m²`);
    assert.ok(walkable < area, `${floor.id}: yürünebilir alan kat alanını aşamaz`);
  }
});

test('görsel duvarlar plan duvarlarıyla aynı sayıda', () => {
  const wallParts = world.parts.filter((p) => p.mat === 'wall' || p.mat === 'facade');
  assert.ok(wallParts.length >= plan.walls.length, 'her plan duvarı için en az bir görsel parça olmalı');
});
