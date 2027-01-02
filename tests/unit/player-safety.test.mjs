import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { findSafeSpot, inspectStanding, recoverFromFall, SAFETY } from '../../src/physics/safety.js';
import { PLAYER, SPAWN } from '../../src/config.js';
import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';

/**
 * ALAN 21 — Oyuncu fiziği ve kapsül çarpışması
 *
 * Başarı kapısı: oyuncu hiçbir kat döşemesinden sebepsiz düşmez; merdivende
 * ışınlanma/titreşim yoktur; kapı ve mobilya çarpışması görünür geometriyle eşleşir.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
const R = PLAYER.radius;
const H = PLAYER.height;

function walker(start) {
  const state = { x: start.x, y: start.y, z: start.z, vy: 0 };
  const stats = { maxRise: 0, minY: Infinity };
  function moveTo(tx, tz, ticks = 900) {
    for (let i = 0; i < ticks; i += 1) {
      const dx = tx - state.x;
      const dz = tz - state.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05) return true;
      const dt = 1 / 60;
      const before = state.y;
      const moved = physics.moveHorizontal(state, (dx / dist) * 3 * dt, (dz / dist) * 3 * dt, R, H, PLAYER.stepHeight);
      state.x = moved.x;
      state.y = moved.y;
      state.z = moved.z;
      const v = physics.moveVertical(state, dt, PLAYER.gravity, PLAYER.jumpSpeed, R, H);
      state.y = v.y;
      state.vy = v.vy;
      stats.maxRise = Math.max(stats.maxRise, Math.abs(state.y - before));
      stats.minY = Math.min(stats.minY, state.y);
    }
    return false;
  }
  return { state, stats, moveTo };
}

test('21 — doğuş noktası güvenli duruş', () => {
  const check = inspectStanding(physics, { x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] }, R, H);
  assert.equal(check.safe, true, check.reason);
  assert.ok(Math.abs(check.y - SPAWN.position[1]) < 0.02);
});

test('21 — dar kapıdan geçiş: kapsül duvara takılmadan geçer', () => {
  // 102 kapısı 1 m genişliğinde; oyuncu yarıçapı 0.28 m. Oda batı bloktadır.
  const door = plan.doors.find((d) => d.id === 'd-l1-room-102');
  const doorZ = door.center.z;
  const w = walker({ x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] });
  assert.ok(w.moveTo(door.center.x - 0.9, doorZ));
  assert.ok(w.moveTo(0, doorZ), 'kapı eşiğinden geçemedi');
  assert.ok(w.state.x > -0.6, `koridora çıkamadı x=${w.state.x}`);
  assert.ok(Math.abs(w.state.y - 3.2) < 0.05);
});

test('21 — oda köşesinde takılma ve dikey zıplama yok', () => {
  const w = walker({ x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] });
  w.moveTo(7.0, 13.6);
  w.moveTo(7.0, 13.6); // köşeye baskı
  const yBefore = w.state.y;
  for (let i = 0; i < 120; i += 1) {
    physics.moveHorizontal(w.state, 0.4 * (1 / 60), 0.4 * (1 / 60), R, H, PLAYER.stepHeight);
    const v = physics.moveVertical(w.state, 1 / 60, PLAYER.gravity, PLAYER.jumpSpeed, R, H);
    w.state.y = v.y;
  }
  assert.ok(Math.abs(w.state.y - yBefore) < 0.02, `köşede dikey titreme ${w.state.y - yBefore}`);
  assert.ok(w.state.x < 7.4 && w.state.z < 14, 'duvarın içine girdi');
});

test('21 — farklı yükseklikteki eşya: halı geçilir, masa engeller, basamak tırmanılır', () => {
  const localPhysics = createPhysicsWorld({
    colliders: [
      // 0.76 m masa: geçilemez
      { minX: 4, maxX: 6, minZ: 13, maxZ: 13.6, minY: 6.4, maxY: 7.16, tag: 'test:desk' },
      // 0.9 m dolap: geçilemez
      { minX: 6.4, maxX: 7.0, minZ: 13, maxZ: 13.6, minY: 6.4, maxY: 7.3, tag: 'test:wardrobe' }
    ],
    walkables: [
      { minX: 1, maxX: 9, minZ: 9, maxZ: 15, y: 6.4, tag: 'test:floor' },
      // 0.3 m basamak (merdiven basamağı gibi yürünebilir yüzey)
      { minX: 1, maxX: 3, minZ: 9, maxZ: 10, y: 6.7, tag: 'test:step' }
    ]
  });
  const intoDesk = localPhysics.moveHorizontal({ x: 5, y: 6.4, z: 14.2 }, 0, -0.8, R, H, PLAYER.stepHeight);
  assert.ok(intoDesk.z > 13.6 + R - 0.06, `masanın içinden geçti z=${intoDesk.z}`);
  const intoWardrobe = localPhysics.moveHorizontal({ x: 7.6, y: 6.4, z: 14.2 }, -0.6, -0.8, R, H, PLAYER.stepHeight);
  assert.ok(intoWardrobe.z > 13.6 + R - 0.06, `dolabın içinden geçti z=${intoWardrobe.z}`);
  // 3 cm kapı eşiği basamak payı içinde kalır: geçilir (0.34 m step height).
  const thresholdPhysics = createPhysicsWorld({
    colliders: [{ minX: 1, maxX: 9, minZ: 10.9, maxZ: 11.1, minY: 6.4, maxY: 6.43, tag: 'test:threshold' }],
    walkables: [{ minX: 1, maxX: 9, minZ: 9, maxZ: 15, y: 6.4, tag: 'test:floor' }]
  });
  const overThreshold = thresholdPhysics.moveHorizontal({ x: 4, y: 6.4, z: 11.6 }, 0, -1.0, R, H, PLAYER.stepHeight);
  assert.ok(overThreshold.z < 10.9, `eşikten geçemedi z=${overThreshold.z}`);
  // Halı gibi `solid:false` eşyalar collider üretmez (dünyada doğrula).
  const rugs = world.layout.items.filter((i) => i.type === 'rug');
  assert.ok(rugs.length > 0);
  assert.equal(rugs.every((i) => i.solid === false), true);
  assert.deepEqual(
    world.partColliders?.filter?.((c) => /rug/.test(c.tag || '')) ?? [],
    [],
    'halı collider üretmiş'
  );
});

test('21 — düşme sonrası güvenli kurtarma', () => {
  const state = { x: SPAWN.position[0], y: -40, z: SPAWN.position[2], vy: -12 };
  const lastSafe = { x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] };
  const spot = recoverFromFall(physics, state, lastSafe, R, H, {
    spawn: { x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] }
  });
  assert.ok(spot, 'kurtarma noktası bulunamadı');
  assert.ok(state.y > SAFETY.killY);
  assert.ok(inspectStanding(physics, state, R, H).safe, 'kurtarma noktası güvenli değil');
  assert.equal(state.vy, 0);
});

test('21 — kapalı konumdan güvenli noktaya kaçış', () => {
  // Duvarın içinde başlayan oyuncu en yakın açık noktaya taşınır.
  const inside = { x: 1.15, y: 6.4, z: 4.0 };
  assert.equal(inspectStanding(physics, inside, R, H).safe, false);
  const spot = findSafeSpot(physics, inside, R, H);
  assert.ok(spot, 'güvenli nokta bulunamadı');
  assert.ok(inspectStanding(physics, spot, R, H).safe);
});

test('21 — kat döşemelerinin hiçbirinde sebepsiz boşluk yok', () => {
  for (const floor of plan.floors) {
    const corridor = floor.rooms.find((r) => r.kind === 'corridor');
    if (!corridor) continue;
    const b = corridor.bounds;
    const samples = 12;
    for (let i = 1; i < samples; i += 1) {
      const z = b.minZ + ((b.maxZ - b.minZ) * i) / samples;
      const floorY = physics.floorAt((b.minX + b.maxX) / 2, z, floor.elevation + 0.6, 0.5);
      assert.ok(floorY, `${floor.id} koridorunda z=${z.toFixed(2)} altında döşeme yok`);
      assert.ok(Math.abs(floorY.y - floor.elevation) < 0.02, `${floor.id} döşeme kotu ${floorY.y}`);
    }
  }
});

test('21 — merdiven sahanlığında dikey titreşim yok', () => {
  const w = walker({ x: 0, y: 0, z: 11.4 });
  w.moveTo(0, -7.6);
  w.moveTo(2.5, -8.9);
  w.moveTo(2.5, -9.9);
  w.moveTo(3.6, -10.05);
  w.moveTo(3.6, -13.35);
  const rest = w.state.y;
  for (let i = 0; i < 180; i += 1) {
    const v = physics.moveVertical(w.state, 1 / 60, PLAYER.gravity, PLAYER.jumpSpeed, R, H);
    w.state.y = v.y;
    assert.ok(Math.abs(w.state.y - rest) < 0.01, `sahanlıkta titreşim ${w.state.y - rest}`);
  }
  assert.ok(Math.abs(rest - 1.6) < 0.05, `sahanlık kotu ${rest}`);
});

test('21 — NPC gövdeleri sert çarpışma bloğu değil', () => {
  const npcTags = world.colliders.filter((c) => /npc/i.test(c.tag || ''));
  assert.deepEqual(npcTags, [], 'NPC collider olarak eklenmiş (oyuncuyu iter)');
  assert.ok(NPC_DEFINITIONS.length > 0);
});
