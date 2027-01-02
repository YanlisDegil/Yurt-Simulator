/**
 * OTURMA / YATMA YERLEŞİMİ (r22) — "herkes kendi odasında veya başka bir yerde".
 *
 * Sınanan kurallar:
 *   1. Her koltuk/yatak gerçek bir mobilyanın üstünde (koordinat mobilyadan üretilir),
 *   2. Yaklaşma noktaları çarpışma dünyasında boş (NPC mobilyaya girmez),
 *   3. Aynı fazda iki NPC aynı noktaya gitmez, aynı odada yığılma olmaz,
 *   4. Oda arkadaşları aynı yatağa yatmaz,
 *   5. Kotlar yalnız `sit` / `lie` / `stand` ve oturan/yatan herkesin `seat`i var.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { buildFurnitureLayout } from '../../src/world/furniture-layout.js';
import { ROOM_SEATS, CORRIDOR_SPOTS, DINING_SPOTS } from '../../src/data/room-seats.js';
import { STANDING_SPOTS, ROTA_PHASES } from '../../src/data/npc-rota.js';
import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { createNpcSystem } from '../../src/game/npc-system.js';

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
const layout = buildFurnitureLayout(plan);
const elevation = (floorId) => plan.floorsById[floorId]?.elevation ?? 0;
const floorOfRoom = (roomId) => plan.floors.find((floor) => floor.rooms.some((room) => room.id === roomId))?.id;

test('her koltuk/yatak gerçek bir mobilyanın üstünde', () => {
  const items = layout.items.filter((item) => ['chair', 'bed', 'bench'].includes(item.type));
  let checked = 0;
  for (const [roomId, seats] of Object.entries(ROOM_SEATS)) {
    for (const seat of seats) {
      const match = items.find(
        (item) =>
          item.roomId === roomId &&
          Math.abs(item.x - seat.seat.x) < 0.55 &&
          Math.abs(item.z - seat.seat.z) < 0.55 &&
          item.type === seat.kind
      );
      assert.ok(match, `${roomId}/${seat.id}: mobilya bulunamadı`);
      checked += 1;
    }
  }
  assert.ok(checked >= 40, `yalnız ${checked} koltuk denetlendi`);
});

test('yaklaşma noktaları boş: NPC koltuğa girmek için mobilyadan geçmiyor', () => {
  const problems = [];
  for (const [roomId, seats] of Object.entries(ROOM_SEATS)) {
    const floorId = floorOfRoom(roomId);
    for (const seat of seats) {
      if (!physics.isFree(seat.approach.x, elevation(floorId), seat.approach.z, 0.28, 1.7)) {
        problems.push(`${roomId}/${seat.id}`);
      }
    }
  }
  for (const [roomId, spots] of Object.entries(CORRIDOR_SPOTS)) {
    const floorId = floorOfRoom(roomId);
    for (const spot of spots) {
      if (!physics.isFree(spot.x, elevation(floorId), spot.z, 0.28, 1.7)) problems.push(`${roomId} koridor (${spot.x}, ${spot.z})`);
    }
  }
  for (const [roomId, spots] of Object.entries(STANDING_SPOTS)) {
    const floorId = floorOfRoom(roomId);
    for (const spot of spots) {
      if (!physics.isFree(spot.x, elevation(floorId), spot.z, 0.28, 1.7)) problems.push(`${roomId}/${spot.id}`);
    }
  }
  assert.deepEqual(problems, [], problems.join('; '));
});

test('duraklar: her faz tanımlı, kot geçerli, oturan/yatan kişinin koltuğu var', () => {
  for (const npc of NPC_DEFINITIONS) {
    for (const phase of ROTA_PHASES) {
      assert.ok(npc.stations[phase], `${npc.id}: ${phase} durağı yok`);
    }
    for (const [phase, station] of Object.entries(npc.stations)) {
      assert.ok(['sit', 'lie', 'stand'].includes(station.pose), `${npc.id}/${phase}: kot ${station.pose}`);
      if (station.pose === 'sit' || station.pose === 'lie') {
        assert.ok(station.seat, `${npc.id}/${phase}: oturuyor ama koltuk yok`);
        assert.ok(Number.isFinite(station.seat.y) && station.seat.y > 0.2, `${npc.id}/${phase}: koltuk yüksekliği`);
        // Gövde koltuğa en fazla 1 m uzaklıkta taşınır (ışınlanma yok).
        const distance = Math.hypot(station.seat.x - station.x, station.seat.z - station.z);
        assert.ok(distance < 1.05, `${npc.id}/${phase}: koltuk ${distance.toFixed(2)} m uzakta`);
      } else {
        assert.equal(station.seat, null, `${npc.id}/${phase}: ayaktayken koltuk verisi`);
      }
    }
  }
});

test('dağılım: aynı fazda kimse aynı noktaya gitmiyor', () => {
  for (const phase of ROTA_PHASES) {
    const points = [];
    for (const npc of NPC_DEFINITIONS) {
      const station = npc.stations[phase];
      // r23: duraklar artık farklı katlarda olabilir → kat durağın odasından.
      points.push({
        id: npc.id,
        x: station.x,
        z: station.z,
        roomId: station.roomId,
        floorId: station.roomId.endsWith('corridor') ? npc.floorId : floorOfRoom(station.roomId),
        onBed: /-bed-/.test(station.seatId || '')
      });
    }
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const a = points[i];
        const b = points[j];
        if (a.floorId !== b.floorId) continue;
        const distance = Math.hypot(a.x - b.x, a.z - b.z);
        // İki yatak yan yana/karşı karşıyaysa yaklaşma noktaları yatakların
        // arasına düşer (101–103'te 4 yataklık dar oda): 0.45 m yeterli
        // (NPC'ler zaten yatak kenarında, 2.15 m arayla oturuyor).
        // Diğer tüm durumlarda 0.6 m korunur.
        const limit = a.onBed && b.onBed ? 0.45 : 0.6;
        assert.ok(distance > limit, `${phase}: ${a.id} ve ${b.id} üst üste (${distance.toFixed(2)} m)`);
      }
    }
    // Aynı odada 4'ten fazla kişi yığılmaz. İstisnalar kalabalık olması gereken
    // yerler: etüt salonu (sıralı derslik), koridor (23 m geçiş), yemekhane
    // (kahvaltı sırası) ve 12-A (30 kişilik sınıf).
    const CROWD_OK = new Set(['l2-study', 'g-dining', 'l2-g12']);
    const perRoom = new Map();
    for (const point of points) perRoom.set(point.roomId, (perRoom.get(point.roomId) || 0) + 1);
    for (const [roomId, count] of perRoom) {
      if (CROWD_OK.has(roomId) || roomId.endsWith('corridor')) continue;
      assert.ok(count <= 4, `${phase}: ${roomId} odasında ${count} kişi`);
    }
  }
});

test('oda arkadaşları aynı yatağa yatmıyor', () => {
  const beds = new Map();
  for (const npc of NPC_DEFINITIONS) {
    const station = npc.stations['lights-out'];
    if (station.pose !== 'lie') continue;
    const key = `${station.roomId}:${station.seatId}`;
    assert.equal(beds.has(key), false, `${npc.id} ile ${beds.get(key)} aynı yatakta`);
    beds.set(key, npc.id);
  }
  assert.ok(beds.size >= 10, `yalnız ${beds.size} kişi yatakta`);
});

test('gündüz dağılımı: aynı anda üç farklı mekân kullanılıyor', () => {
  for (const phase of ['free', 'school', 'study-1']) {
    const rooms = new Set(NPC_DEFINITIONS.map((npc) => npc.stations[phase].roomId));
    assert.ok(rooms.size >= 4, `${phase}: yalnız ${rooms.size} mekân kullanılıyor (${[...rooms].join(', ')})`);
  }
});

test('sistem: akşam oturuyor/yatıyor, ışıklar kapanınca herkes yatakta', () => {
  const system = createNpcSystem({ plan, physics });
  // 22:00 → akşam serbest: herkes odasında oturuyor ya da yatıyor.
  system.update(0.016, { clockMinutes: 22 * 60 });
  for (const npc of system.list()) {
    assert.ok(['sit', 'lie', 'stand'].includes(npc.pose), `${npc.id}: kot yok`);
    if (npc.pose !== 'stand') assert.ok(npc.seat, `${npc.id}: koltuk verisi yok`);
  }
  // 23:45 → ışıklar kapalı: en az 10 kişi yatağa yatmış olmalı.
  system.update(0.016, { clockMinutes: 23 * 60 + 45 });
  for (let tick = 0; tick < 1200; tick += 1) system.update(0.1, { clockMinutes: 23 * 60 + 45 });
  const lying = system.list().filter((npc) => npc.pose === 'lie');
  assert.ok(lying.length >= 10, `yalnız ${lying.length} kişi yatakta`);
  for (const npc of lying) {
    // Yatak şiltesi 0.55 m: gövde bu yüksekliğe yayılır.
    assert.ok(Math.abs(npc.seat.y - 0.55) < 0.01, `${npc.id}: yatak yüksekliği ${npc.seat.y}`);
  }
});

test('sistem: oturan NPC konuşurken gövdesini çevirmiyor (sandalyeden düşmüyor)', () => {
  const system = createNpcSystem({ plan, physics });
  system.update(0.016, { clockMinutes: 19 * 30 }); // birinci etüt: masalarda
  let tick = 0;
  for (const npc of system.list()) {
    if (npc.pose !== 'sit') continue;
    system.beginTalk(npc.id);
    system.update(0.1, { clockMinutes: 19 * 30, playerPosition: { x: npc.x + 3, y: npc.y, z: npc.z } });
    const after = system.list().find((entry) => entry.id === npc.id);
    assert.equal(after.pose, 'sit', `${npc.id}: konuşurken kot bozuldu`);
    assert.ok(Math.abs(after.rotY - npc.rotY) < 1e-6, `${npc.id}: oturan gövde döndü`);
    system.endTalk();
    tick += 1;
    if (tick >= 3) break;
  }
  assert.ok(tick > 0, 'hiç oturan NPC bulunamadı');
});

test('yürürken kot uygulanmıyor: NPC havada oturmuyor', () => {
  const system = createNpcSystem({ plan, physics });
  system.update(0.016, { clockMinutes: 18 * 60 + 40 }); // ders→serbest geçişi: herkes yola çıkar
  let walking = 0;
  for (let tick = 0; tick < 90; tick += 1) {
    system.update(0.1, { clockMinutes: 18 * 60 + 40 });
    for (const npc of system.list()) {
      if (npc.state !== 'walk') continue;
      walking += 1;
      assert.equal(npc.pose, 'stand', `${npc.id}: yürürken ${npc.pose}`);
      assert.equal(npc.seat, null, `${npc.id}: yürürken koltuk hedefi taşıyor`);
    }
  }
  assert.ok(walking > 0, 'hiç yürüyen NPC yok');
});

test('yemekhane sırası: noktalar boş ve birbirinden uzak', () => {
  const floorId = floorOfRoom('g-dining');
  assert.ok(DINING_SPOTS.length >= 8, `yalnız ${DINING_SPOTS.length} sıra noktası`);
  for (const spot of DINING_SPOTS) {
    assert.ok(
      physics.isFree(spot.x, elevation(floorId), spot.z, 0.28, 1.7),
      `sıra noktası dolu: (${spot.x}, ${spot.z})`
    );
  }
  for (let i = 0; i < DINING_SPOTS.length; i += 1) {
    for (let j = i + 1; j < DINING_SPOTS.length; j += 1) {
      const d = Math.hypot(DINING_SPOTS[i].x - DINING_SPOTS[j].x, DINING_SPOTS[i].z - DINING_SPOTS[j].z);
      assert.ok(d >= 0.9, `iki sıra noktası çok yakın (${d.toFixed(2)} m)`);
    }
  }
});
