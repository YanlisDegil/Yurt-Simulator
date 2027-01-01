import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { createLocator } from '../../src/world/locate.js';
import { PLAYER, SPAWN } from '../../src/config.js';

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
const locator = createLocator(plan);
const R = PLAYER.radius;
const H = PLAYER.height;
const STEP = PLAYER.stepHeight;

// Testler zemin kattan yürüyüşü doğrular; oyun içi doğuş noktası artık 102'de
// (ALAN 12). Varsayılan başlangıç bu yüzden açıkça giriş koridorudur.
function makeWalker(start = { x: 0, y: 0, z: 11.4 }) {
  const state = { x: start.x, y: start.y, z: start.z, vy: 0 };
  const stats = { maxRise: 0, minY: Infinity, maxY: -Infinity, ticks: 0, blocked: 0 };

  function moveTo(tx, tz, maxTicks = 900) {
    for (let i = 0; i < maxTicks; i += 1) {
      const dx = tx - state.x;
      const dz = tz - state.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05) return true;
      const dt = 1 / 60;
      const speed = 3.0;
      const before = state.y;
      const moved = physics.moveHorizontal(state, (dx / dist) * speed * dt, (dz / dist) * speed * dt, R, H, STEP);
      state.x = moved.x;
      state.y = moved.y;
      state.z = moved.z;
      if (moved.blocked) stats.blocked += 1;
      const vertical = physics.moveVertical(state, dt, 20, 4.2, R, H);
      state.y = vertical.y;
      state.vy = vertical.vy;
      stats.maxRise = Math.max(stats.maxRise, Math.abs(state.y - before));
      stats.minY = Math.min(stats.minY, state.y);
      stats.maxY = Math.max(stats.maxY, state.y);
      stats.ticks += 1;
    }
    return false;
  }

  return { state, stats, moveTo };
}

test('doğuş noktası oyuncunun odasında (102) ve zeminde', () => {
  const at = locator.locate(SPAWN.position[0], SPAWN.position[1], SPAWN.position[2]);
  // Gerçek binada 102 numaralı oda 1. kattadır; doğuş oradadır.
  assert.equal(SPAWN.floorId, 'level-1');
  assert.equal(at.floorId, 'level-1');
  assert.equal(at.room.id, 'l1-room-102');
  assert.ok(physics.floorAt(SPAWN.position[0], SPAWN.position[2], SPAWN.position[1], 0.4), 'zemin yok');
});

test('odadan koridora ve merdivene yürüyüş', () => {
  const walker = makeWalker({ x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] });
  const room = plan.floorsById['level-1'].rooms.find((r) => r.id === 'l1-room-102');
  const door = plan.doors.find((d) => d.id === 'd-l1-room-102');
  const doorZ = door.center.z;
  // 102 batı bloktadır: kapı oda içinden doğuya (koridora) açılır.
  assert.ok(walker.moveTo(door.center.x - 0.9, doorZ), 'oda içinde kapıya yürünemedi');
  assert.ok(walker.moveTo(door.center.x, doorZ), 'kapı eşiğine ulaşılamadı');
  assert.ok(walker.moveTo(0.0, doorZ), 'koridora çıkılamadı');
  assert.ok(room.bounds.minZ < doorZ && room.bounds.maxZ > doorZ);
  assert.ok(walker.moveTo(0.0, -7.6), 'merdiven holüne ulaşılamadı');
  assert.ok(Math.abs(walker.state.y - 3.2) < 0.12, `y=${walker.state.y}`);
  assert.ok(walker.stats.maxRise <= PLAYER.stepHeight + 1e-6);
});

test('merdivenle 1. kata çıkış: ışınlanma yok, adımlar rıht kadar', () => {
  const walker = makeWalker();
  walker.moveTo(0, -7.6);
  walker.moveTo(2.5, -8.9); // merdiven kapısı
  walker.moveTo(2.5, -9.9);
  walker.moveTo(3.6, -10.05); // doğu kolu başlangıcı
  walker.moveTo(3.6, -13.35); // ara sahanlık
  assert.ok(Math.abs(walker.state.y - 1.6) < 0.05, `sahanlık y=${walker.state.y}`);
  walker.moveTo(1.3, -13.35); // batı koluna geç
  walker.moveTo(1.3, -9.9); // üst kata tırman
  walker.moveTo(2.5, -8.9);
  assert.ok(Math.abs(walker.state.y - 3.2) < 0.05, `1. kat y=${walker.state.y}`);
  walker.moveTo(0.6, -7.4);
  walker.moveTo(0.4, -3.0);
  const at = locator.locate(walker.state.x, walker.state.y, walker.state.z);
  assert.equal(at.floorId, 'level-1', `${at.floorId}: ${at.roomName}`);
  assert.ok(walker.stats.maxRise <= PLAYER.stepHeight + 1e-6, `tek tikte ${walker.stats.maxRise} m`);
  assert.ok(walker.stats.minY >= -0.02, 'zemine gömülme');
});

test('merdivenle inip zemine dönüş', () => {
  const walker = makeWalker({ x: 0.4, y: 3.2, z: -3.0 });
  walker.moveTo(0.6, -7.4);
  walker.moveTo(2.5, -8.9);
  walker.moveTo(1.3, -9.9);
  walker.moveTo(1.3, -13.35);
  walker.moveTo(3.6, -13.35);
  walker.moveTo(3.6, -9.9);
  walker.moveTo(2.5, -8.9);
  const at = locator.locate(walker.state.x, walker.state.y, walker.state.z);
  assert.equal(at.floorId, 'ground');
  assert.ok(Math.abs(walker.state.y) < 0.06, `y=${walker.state.y}`);
  assert.ok(walker.stats.maxRise <= PLAYER.stepHeight + 1e-6);
});

test('bodruma iniş ve bodrum holü', () => {
  const walker = makeWalker();
  walker.moveTo(0, -7.6);
  walker.moveTo(-2.5, -8.9); // bodrum merdiven kapısı
  walker.moveTo(-3.7, -10.2); // batı kolu üst basamağı
  walker.moveTo(-3.7, -13.3); // sahanlık
  walker.moveTo(-1.3, -13.3);
  walker.moveTo(-1.3, -9.9); // bodrum sahanlığı
  walker.moveTo(-2.5, -8.9);
  const at = locator.locate(walker.state.x, walker.state.y, walker.state.z);
  assert.equal(at.floorId, 'basement', `${at.floorId} y=${walker.state.y}`);
  assert.ok(Math.abs(walker.state.y + 3.2) < 0.06, `bodrum y=${walker.state.y}`);
});

test('duvarlar geçilmez: koridordan yan duvara yürüyüş', () => {
  const walker = makeWalker();
  // z = 2.5: her iki yanda da kapı açıklığı yok (WC kapısı z≈1.18, yemekhane kapısı z≈5.49)
  walker.moveTo(0, 2.5);
  walker.moveTo(4, 2.5);
  assert.ok(walker.state.x < 1.15 - R + 0.06, `doğu x=${walker.state.x}`);
  walker.moveTo(-4, 2.5);
  assert.ok(walker.state.x > -1.15 + R - 0.06, `batı x=${walker.state.x}`);
});

test('baş üstü açıklığı: sahanlıkta ve koridorda 1.75 m', () => {
  const { y } = { y: 1.6 };
  const ceiling = physics.ceilingAt(1.3, -13.3, y, R);
  assert.ok(ceiling - y >= H, `sahanlık açıklığı ${ceiling - y}`);
  const corridorCeiling = physics.ceilingAt(0, 4, 0, R);
  assert.ok(corridorCeiling >= H, `koridor açıklığı ${corridorCeiling}`);
});

test('2. katta kuyu ağzı korkuluğu düşmeyi engeller', () => {
  const walker = makeWalker({ x: 3.6, y: 6.4, z: -9.7 });
  walker.moveTo(3.6, -12.5, 240);
  assert.ok(walker.state.z > -10.5, `korkuluk geçildi z=${walker.state.z}`);
  assert.ok(Math.abs(walker.state.y - 6.4) < 0.1, `düşme y=${walker.state.y}`);
});

test('hareketli kapı kutusu geçişi kapatır ve kaldırılınca açılır', () => {
  const spot = { x: 0, y: 0, z: 6.0 };
  assert.ok(physics.isFree(spot.x, spot.y, spot.z, R, H, 0));
  physics.setDynamicBox('test-door', {
    minX: -1.2, maxX: 1.2, minY: 0, maxY: 2.1, minZ: 5.9, maxZ: 6.1, tag: 'test-door'
  });
  assert.ok(!physics.isFree(spot.x, spot.y, spot.z, R, H, 0));
  const walker = makeWalker({ x: 0, y: 0, z: 7.2 });
  walker.moveTo(0, 4.5, 240);
  assert.ok(walker.state.z > 6.1, `kapıdan geçti z=${walker.state.z}`);
  physics.setDynamicBox('test-door', null);
  assert.ok(physics.isFree(spot.x, spot.y, spot.z, R, H, 0));
});

test('fizik dünyası yürüme yüzeyi ve çarpışma sayısı raporlar', () => {
  assert.ok(physics.colliderCount > 300);
  assert.ok(physics.walkableCount >= 80);
});
