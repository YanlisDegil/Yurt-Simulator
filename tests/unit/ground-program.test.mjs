import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { PLAYER } from '../../src/config.js';

/**
 * ZEMİN KAT — kullanıcı tarifine göre giriş, yemekhane ve sol taraf sırası.
 *
 * Tarif (özet):
 *  - Dışarıdan birkaç basamakla çıkılır, giriş kapısı biraz yüksektedir.
 *  - Dış kapı → ~1 m ince giriş holü → ikinci kapı → ana koridor.
 *  - Yemekhane SAĞDA (doğu), büyük ve ayrı bir mekân.
 *  - Sol sırası: müdür → personel → tuvalet+lavabo (tek alan, görev 8).
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
const ground = plan.floorsById.ground;
const roomOf = (id) => ground.rooms.find((r) => r.id === id);
const doorOf = (id) => plan.doors.find((d) => d.id === id);

test('giriş: dış basamaklar → sahanlık → dış kapı → ince hol → ikinci kapı', () => {
  const entry = plan.site.entry;
  assert.ok(entry, 'giriş verisi yok');
  assert.ok(entry.steps.length >= 2, 'dış basamak yok');
  assert.ok(entry.steps[0].y < 0 && entry.yard.y < entry.steps[entry.steps.length - 1].y, 'basamaklar yukarı çıkmıyor');

  const outer = doorOf('d-entrance');
  const inner = doorOf('d-vestibule-inner');
  assert.ok(outer?.exterior, 'dış kapı yok');
  assert.ok(inner, 'ikinci kapı yok');

  const gap = Math.abs(inner.center.z - outer.center.z);
  assert.ok(gap >= 0.9 && gap <= 2.0, `iki kapı arası ${gap.toFixed(2)} m — ~1 m olmalı`);

  const vestibule = roomOf('g-vestibule');
  const corridor = roomOf('g-corridor');
  assert.ok(vestibule, 'giriş holü odası yok');
  assert.ok(corridor, 'ana koridor yok');
  assert.ok(vestibule.bounds.minZ >= corridor.bounds.maxZ - 1e-6, 'hol koridorun güneyinde olmalı');
});

test('giriş basamakları yürünebilir: avludan hole fizikle çıkılıyor', () => {
  const walkableTags = world.walkables.filter((w) => String(w.tag).startsWith('entry:')).map((w) => w.tag);
  assert.ok(walkableTags.includes('entry:landing'), 'sahanlık yürüme yüzeyi yok');
  assert.ok(walkableTags.includes('entry:yard'), 'avlu yürüme yüzeyi yok');

  const R = PLAYER.radius;
  const H = PLAYER.height;
  const yard = plan.site.entry.yard;
  const state = { x: 0, y: yard.y, z: yard.minZ + 0.6, vy: 0 };
  for (let i = 0; i < 900; i += 1) {
    const dz = -1.6 - state.z;
    const dist = Math.abs(dz);
    if (dist < 0.05) break;
    const moved = physics.moveHorizontal(state, 0, Math.sign(dz) * Math.min(0.05, dist), R, H, PLAYER.stepHeight);
    state.x = moved.x;
    state.y = moved.y;
    state.z = moved.z;
    const vertical = physics.moveVertical(state, 1 / 60, 20, 4.2, R, H);
    state.y = vertical.y;
    state.vy = vertical.vy;
  }
  assert.ok(Math.abs(state.y) < 0.06, `sahanlık kotuna çıkılamadı (y=${state.y.toFixed(2)})`);
  assert.ok(state.z < plan.site.zMax, 'dış kapıya ulaşılamadı');
});

test('yemekhane sağda (doğu), girişi koridorun doğu duvarında', () => {
  const dining = roomOf('g-dining');
  assert.ok(dining.bounds.minX > 0, 'yemekhane doğuda değil');
  const door = doorOf('d-dining');
  assert.ok(door, 'yemekhane kapısı yok');
  assert.ok(door.center.x > 0.9, 'yemekhane kapısı koridorun doğu duvarında değil');
  // Yemekhane büyük ve ferah olmalı.
  const area = (dining.bounds.maxX - dining.bounds.minX) * (dining.bounds.maxZ - dining.bounds.minZ);
  assert.ok(area > 90, `yemekhane alanı ${area.toFixed(1)} m² — büyük olmalı`);
});

test('sol taraf sırası: müdür → personel → tuvalet ve lavabo (tek alan)', () => {
  const order = ['g-director', 'g-staff', 'g-wc'].map(roomOf);
  for (const room of order) assert.ok(room, 'oda eksik');
  for (const room of order) assert.ok(room.bounds.maxX < 0, `${room.id} batıda değil`);
  // Girişten (güney, büyük z) merdivene (kuzey, küçük z) doğru sıra.
  for (let i = 0; i < order.length - 1; i += 1) {
    assert.ok(
      order[i].bounds.minZ > order[i + 1].bounds.maxZ - 1e-6,
      `${order[i].id} ${order[i + 1].id} odasından güneyde olmalı`
    );
  }
  // Islak hacim merdivene en yakın odadır.
  assert.ok(order[2].bounds.minZ <= ground.rooms.find((r) => r.id === 'g-hall').bounds.maxZ + 1e-6);
  // Görev 8: ayrı lavabo odası olmayacak; lavabo tuvaletle aynı alanda.
  assert.ok(!ground.rooms.some((r) => r.id === 'g-wash'), 'ayrı lavabo odası hâlâ duruyor');
  const wetItems = world.layout.items.filter((item) => item.roomId === 'g-wc').map((item) => item.type);
  assert.ok(wetItems.includes('sink'), 'ıslak hacimde lavabo yok');
  // r25 kullanıcı kuralı: klozet yasak — yere gömülü alaturka tekne kullanılır.
  assert.ok(wetItems.includes('squatToilet'), 'ıslak hacimde alaturka tuvalet yok');
  assert.equal(wetItems.includes('toilet'), false, 'klozet (batı tipi) kaldı');
});

test('koridora girince sağda masa var, yürüme genişliği korunuyor', () => {
  const corridor = roomOf('g-corridor');
  const tables = world.layout.items.filter(
    (item) => item.roomId === 'g-corridor' && item.type === 'table'
  );
  assert.ok(tables.length >= 1, 'koridorda masa yok');
  const table = tables[0];
  assert.ok(table.x > 0, 'masa sağda (doğu) değil');
  assert.ok(table.z > corridor.bounds.maxZ - 3.0, 'masa girişe yakın değil');
  // Masanın batı kenarı ile koridorun batı duvarı arasında en az 1.4 m kalmalı.
  const clear = table.x - table.w / 2 - corridor.bounds.minX;
  assert.ok(clear >= 1.4, `koridor geçişi ${clear.toFixed(2)} m — dar`);
});

test('her ıslak hacim kapısı gerçek duvar boşluğundan geçiyor', () => {
  for (const id of ['g-wc']) {
    const door = doorOf(`d-${id}`);
    assert.ok(door, `${id} kapısı yok`);
    const opening = ground.walls
      .flatMap((wall) => wall.openings)
      .filter((opening) => opening.id.endsWith(`/d-${id}`));
    assert.equal(opening.length, 1, `${id} için duvar açıklığı yok`);
    assert.ok(
      physics.isFree(door.center.x, 0, door.center.z, 0.3, 1.7),
      `${id} kapı boşluğundan geçilemiyor`
    );
  }
});

test('bütün kapılar gerçek duvar boşluğu ve geçilebilir eşik', () => {
  const floorsById = plan.floorsById;
  const problems = [];
  for (const floor of plan.floors) {
    const openings = floor.walls.flatMap((wall) => wall.openings);
    for (const door of floor.doors) {
      if (door.type === 'passage') continue;
      const opening = openings.find((entry) => entry.id === `${floor.id}/${door.id}`);
      if (!opening) {
        problems.push(`${floor.id}/${door.id}: duvar açıklığı yok`);
        continue;
      }
      const y = floorsById[floor.id].elevation;
      if (!physics.isFree(door.center.x, y, door.center.z, 0.28, 1.7)) {
        problems.push(`${floor.id}/${door.id}: eşikten geçilemiyor`);
      }
    }
  }
  assert.deepEqual(problems, [], problems.join('; '));
});
