import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { createNpcSystem, planRoute } from '../../src/game/npc-system.js';
import { NPC_DEFINITIONS, stationFor, npcById } from '../../src/world/npc-spec.js';

const plan = buildPlan();
const minutes = (h, m = 0) => h * 60 + m;

test('NPC tanımları: 16 karakter, roller doğru, mevcut üç karakter korunur', () => {
  // r20: mevcut üç karakter (sefa/semih/kemal) SİLİNMEDİ, listeye 13 yeni
  // karakter eklendi. Sıra korunur: mevcutlar başta, yeniler sonra.
  assert.deepEqual(NPC_DEFINITIONS.slice(0, 3).map((npc) => npc.id), ['sefa', 'semih', 'kemal']);
  assert.equal(NPC_DEFINITIONS.length, 16);
  assert.equal(npcById('sefa').role, 'Kantinci');
  assert.equal(npcById('bulent-kaya').role, 'Nöbetçi Öğretmen');
  assert.equal(npcById('sinem-kurutman').role, '12-A Öğrencisi');
  assert.equal(npcById('semih').role, 'Etüt Başkanı');
  assert.equal(npcById('kemal').role, 'Öğrenci');
  for (const npc of NPC_DEFINITIONS) {
    assert.ok(npc.height > 1.5 && npc.height < 2.0, `${npc.id}: boy`);
    assert.ok(npc.stations._default, `${npc.id}: varsayılan durak yok`);
    for (const [phase, station] of Object.entries(npc.stations)) {
      assert.ok(station.roomId, `${npc.id}/${phase}: oda yok`);
      assert.ok(Number.isFinite(station.x) && Number.isFinite(station.z), `${npc.id}/${phase}: konum`);
    }
  }
});

test('program durakları saatle değişir (etüt / teneffüs)', () => {
  // r23: 1. katta etüt salonu yok — salon 2. katta (`l2-study`).
  const semih = npcById('semih');
  assert.equal(stationFor(semih, 'study-1').roomId, 'l2-study');
  assert.equal(stationFor(semih, 'break').roomId, 'l2-study');
  // Teneffüste aynı salonda farklı nokta: kimse aynı masaya dönmez.
  assert.notEqual(
    `${stationFor(semih, 'study-1').x}:${stationFor(semih, 'study-1').z}`,
    `${stationFor(semih, 'break').x}:${stationFor(semih, 'break').z}`
  );
  assert.equal(stationFor(semih, 'bilinmeyen').roomId, 'l2-study', 'bilinmeyen faz varsayılana düşer');
  const kemal = npcById('kemal');
  assert.equal(stationFor(kemal, 'study-1').roomId, 'l2-study');
  assert.equal(stationFor(kemal, 'free').roomId, 'level-1-corridor');
});

test('yol planı koridordan geçer ve kapı noktaları içerir', () => {
  const route = planRoute(
    plan,
    'level-2',
    { roomId: 'level-2-room-201', x: -5.4, z: 0.2 },
    { roomId: 'l1-study', x: 4.2, z: -1.6 }
  );
  assert.ok(route.length >= 4, `durak sayısı ${route.length}`);
  assert.ok(route.some((point) => point.doorId), 'kapı noktası yok');
  assert.ok(route.some((point) => Math.abs(point.x) < 0.01), 'koridor eksenine girmiyor');
  const last = route[route.length - 1];
  assert.equal(last.x, 4.2);
  assert.equal(last.z, -1.6);
  // Aynı odada: tek nokta
  const same = planRoute(plan, 'level-1', { roomId: 'l1-study', x: 1, z: 1 }, { roomId: 'l1-study', x: 3, z: 3 });
  assert.equal(same.length, 1);
});

test('sistem: NPC teneffüste hedefe yürür, varır ve durur', () => {
  const system = createNpcSystem({ plan });
  // 18:40 → serbest zaman; Kemal koridorda
  system.update(0.016, { clockMinutes: minutes(18, 40) });
  const start = system.list().find((npc) => npc.id === 'kemal');
  assert.ok(start.walking, 'Kemal yürümüyor');

  // 40 saniye boyunca ilerlet: 1.25 m/s × 40 s = 50 m (yol ≤ 20 m)
  let remaining = 40;
  while (remaining > 0) {
    system.update(0.1, { clockMinutes: minutes(18, 40) });
    remaining -= 0.1;
  }
  const kemal = system.list().find((npc) => npc.id === 'kemal');
  assert.equal(kemal.state, 'idle', `durum ${kemal.state}`);
  const station = stationFor(npcById('kemal'), 'free');
  assert.ok(Math.abs(kemal.x - station.x) < 0.2, `x ${kemal.x} ≠ ${station.x}`);
  assert.ok(Math.abs(kemal.z - station.z) < 0.2, `z ${kemal.z} ≠ ${station.z}`);
});

test('sistem: saat 19:00 olunca Semih etüt masasına gider', () => {
  const system = createNpcSystem({ plan });
  // Semih sabah holünde (morning), sonra 19:00
  system.update(0.016, { clockMinutes: minutes(7, 0) });
  const before = system.list().find((npc) => npc.id === 'semih');
  assert.ok(before.walking, 'Semih sabah durağına yürümeli');
  // 19:00'a atla
  system.update(0.016, { clockMinutes: minutes(19, 5) });
  const studyStation = stationFor(npcById('semih'), 'study-1');
  let elapsed = 0;
  while (elapsed < 120) {
    system.update(0.1, { clockMinutes: minutes(19, 5) });
    elapsed += 0.1;
  }
  const semih = system.list().find((npc) => npc.id === 'semih');
  assert.equal(semih.state, 'idle');
  assert.ok(Math.abs(semih.x - studyStation.x) < 0.2);
  assert.ok(Math.abs(semih.z - studyStation.z) < 0.2);
  // r23: etüt salonu 2. katta (6.4 m) — NPC merdivenden çıkar.
  assert.equal(semih.y, 6.4, 'etüt salonu 2. katta olmalı');
  assert.equal(semih.floorId, 'level-2');
});

test('sistem: konuşma sırasında NPC durur ve oyuncuya döner', () => {
  const system = createNpcSystem({ plan });
  system.update(0.016, { clockMinutes: minutes(20, 20) });
  const started = system.beginTalk('semih');
  assert.ok(started);
  assert.equal(system.talking(), 'semih');
  system.update(0.5, { clockMinutes: minutes(20, 20), playerPosition: { x: 0, y: 6.4, z: 14 } });
  const semih = system.list().find((npc) => npc.id === 'semih');
  assert.equal(semih.state, 'talk');
  const expectedYaw = Math.atan2(0 - semih.x, 14 - semih.z);
  assert.ok(Math.abs(semih.rotY - expectedYaw) < 0.001, 'oyuncuya dönmüyor');
  system.endTalk();
  assert.equal(system.talking(), null);
  system.update(0.1, { clockMinutes: minutes(20, 20) });
  assert.notEqual(system.list().find((npc) => npc.id === 'semih').state, 'talk');
});

test('sistem: yakınlık seçimi mesafe ve bakış yönüne saygı duyar', () => {
  const system = createNpcSystem({ plan });
  system.update(0.016, { clockMinutes: minutes(18, 40) });
  const sefa = system.list().find((npc) => npc.id === 'sefa');

  const near = { x: sefa.x, y: sefa.y + 1.6, z: sefa.z + 1.4 };
  const found = system.pick(near, { x: 0, y: 0, z: -1 });
  assert.equal(found.id, 'sefa', 'yakındaki NPC seçilmedi');

  const away = { x: sefa.x + 20, y: sefa.y + 1.6, z: sefa.z + 20 };
  assert.equal(system.pick(away, { x: 0, y: 0, z: 1 }), null);

  // Sırtı dönük ve uzakta: seçilmemeli
  const behind = { x: sefa.x, y: sefa.y + 1.6, z: sefa.z + 2.2 };
  assert.equal(system.pick(behind, { x: 0, y: 0, z: 1 }), null, 'bakış yönü yok sayıldı');
});

test('sistem: kapıya yaklaşınca açma kancası bir kez çağrılır', () => {
  const calls = [];
  const system = createNpcSystem({
    plan,
    onDoorApproach: (payload) => calls.push(payload)
  });
  system.update(0.016, { clockMinutes: minutes(18, 40) });
  for (let i = 0; i < 600; i += 1) system.update(0.05, { clockMinutes: minutes(18, 40) });
  assert.ok(calls.length > 0, 'kapı kancası hiç çağrılmadı');
  for (const call of calls) {
    assert.ok(call.floorId, 'kat bilgisi yok');
    assert.ok(call.doorId, 'kapı kimliği yok');
    assert.ok(Number.isFinite(call.x) && Number.isFinite(call.z));
  }
  // Aynı NPC için aynı kapı art arda tetiklenmemeli (kanca NPC+kapı başına bir
  // kez). r20: 16 NPC aynı kapıdan geçebilir, bu yüzden kapı kimliği tek başına
  // değil, NPC kimliğiyle birlikte değerlendirilir.
  const pairs = calls.map((call) => `${call.npcId ?? '?'}:${call.doorId}`);
  assert.equal(new Set(pairs).size, pairs.length, 'aynı NPC aynı kapıyı tekrar tekrar tetikledi');
});

test('sistem deterministik: aynı girdi aynı konum', () => {
  const a = createNpcSystem({ plan });
  const b = createNpcSystem({ plan });
  for (let i = 0; i < 200; i += 1) {
    a.update(0.05, { clockMinutes: minutes(17, 0) });
    b.update(0.05, { clockMinutes: minutes(17, 0) });
  }
  const listA = a.list();
  const listB = b.list();
  for (let i = 0; i < listA.length; i += 1) {
    assert.equal(listA[i].x, listB[i].x);
    assert.equal(listA[i].z, listB[i].z);
    assert.equal(listA[i].rotY, listB[i].rotY);
  }
});
