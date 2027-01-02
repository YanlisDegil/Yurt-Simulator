import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { createNpcSystem } from '../../src/game/npc-system.js';
import { buildBodySegments } from '../../src/world/npc-geometry.js';
import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';

/** ALAN 31/32 — NPC'ler mobilyanın içinden geçmez, insan silueti taşır. */

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });

test('NPC gövdesi segmentli ve siluetli (tek kutu değil)', () => {
  const segments = buildBodySegments({ height: 1.78 });
  const names = segments.map((s) => s.name);
  for (const required of ['pelvis', 'torso', 'head', 'hair', 'armLeft', 'armRight', 'thighLeft', 'shinLeft', 'footLeft']) {
    assert.ok(names.includes(required), `${required} segmenti yok`);
  }
  const torso = segments.find((s) => s.name === 'torso');
  assert.ok(torso.parts.length >= 2, 'gövde tek kutudan ibaret');
  // Kollar/bacaklar silindir, omuzlar küre: kutu görünümü kırılmış olmalı.
  const shapes = segments.flatMap((s) => s.parts.map((p) => p.shape));
  assert.ok(shapes.includes('cyl'), 'silindir uzuv yok');
  assert.ok(shapes.includes('sphere'), 'yuvarlatılmış eklem yok');
});

test('NPC yürürken mobilya/duvar içine girmiyor', () => {
  const system = createNpcSystem({ plan, physics });
  let violations = 0;
  for (let tick = 0; tick < 2400; tick += 1) {
    // 08:00 → 22:00 arası saat ilerlet: NPC'ler ders/etüt/yatakhane arasında dolaşır.
    const clockMinutes = 8 * 60 + (tick / 2400) * (14 * 60);
    system.update(1 / 30, { clockMinutes, playerPosition: null });
    for (const npc of system.list()) {
      // Durağan (oturuyor/yatıyor) pozisyonlar mobilyaya yakın olabilir; yürüyüş
      // sırasında gövde hiçbir katı kutunun içine girmemeli.
      if (npc.state !== 'walk') continue;
      // r23: katlar arası geçişte NPC basamak/sahanlık gövdesindedir; orada
      // kat zemininin çarpışma testi anlamsız (basamaklar katı kutu değildir).
      const floorY = plan.floorsById[npc.floorId]?.elevation ?? 0;
      if (npc.onStair || Math.abs(npc.y - floorY) > 0.05) continue;
      if (!physics.isFree(npc.x, floorY, npc.z, 0.2, 1.6)) violations += 1;
    }
  }
  assert.equal(violations, 0, `${violations} tikte NPC mobilyanın içinde`);
});

test('NPC hedefe varıyor (yol tıkanınca kilitlenmiyor)', () => {
  const system = createNpcSystem({ plan, physics });
  const start = system.list().map((n) => ({ x: n.x, z: n.z }));
  // Gün boyunca saat ilerlet: NPC'ler ders/etüt/yatakhane arasında yer değiştirir.
  for (let tick = 0; tick < 1800; tick += 1) {
    const clockMinutes = 8 * 60 + (tick / 1800) * (14 * 60);
    system.update(1 / 30, { clockMinutes, playerPosition: null });
  }
  const moved = system.list().filter((n, i) => Math.hypot(n.x - start[i].x, n.z - start[i].z) > 0.5);
  assert.ok(moved.length >= 1, 'hiçbir NPC yer değiştirmedi');
  assert.ok(NPC_DEFINITIONS.length >= 3);
});

test('her NPC durağı mobilyanın dışında (masanın içinde durmuyor)', () => {
  const problems = [];
  // Kot, NPC'nin ev katına değil **durağın odasının** katına göre sorulur:
  // r22'de kahvaltı yemekhanede (giriş katı), NPC'lerin odası 1. katta.
  const floorOfRoom = (roomId) =>
    plan.floors.find((floor) => floor.rooms.some((room) => room.id === roomId))?.id;
  for (const definition of NPC_DEFINITIONS) {
    for (const [phaseId, station] of Object.entries(definition.stations)) {
      const floorId = station.roomId?.endsWith('corridor') ? definition.floorId : floorOfRoom(station.roomId);
      const floorY = plan.floorsById[floorId || definition.floorId]?.elevation ?? 0;
      if (!physics.isFree(station.x, floorY, station.z, 0.26, 1.7)) {
        problems.push(`${definition.id}.${phaseId} (${station.x}, ${station.z})`);
      }
    }
  }
  assert.deepEqual(problems, [], problems.join('; '));
});
