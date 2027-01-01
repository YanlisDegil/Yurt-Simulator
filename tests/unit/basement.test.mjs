import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { buildFurnitureLayout } from '../../src/world/furniture-layout.js';
import { createLocator } from '../../src/world/locate.js';
import { auditFloorAccess } from '../../src/world/circulation.js';
import { FLOOR_LIGHT_PROFILE } from '../../src/world/architecture.js';
import { FLOOR_CONTRACT } from '../../src/data/floors.js';

/**
 * ALAN 06 — BODRUM KAT VE GEÇİCİ ALANLAR
 *
 * Bodrumdaki dört bölmenin işlevi kullanıcı tarafından doğrulanmadı. Bu yüzden
 * "depo", "kazan dairesi", "sığınak" gibi iddialar ne isimde ne eşyada geçebilir;
 * aydınlatma kısıtlı ama oynanabilir kalır ve yön levhaları karanlıkta okunur.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const locator = createLocator(plan);
const basement = plan.floorsById.basement;
const provisionalRooms = basement.rooms.filter((r) => r.provisional);
const FORBIDDEN = [/depo/i, /kazan/i, /sığınak/i, /tank/i, /arşiv/i];

test('bodrumda oda uydurulmaz: tek açık alan', () => {
  // Kullanıcı kuralı: bodrumda oda uydurulmaz, yalnız mimari bağlantı + temel
  // geometri. Bu yüzden bodrum tek bölünmemiş açık alan + hol + kısa koridordur.
  assert.equal(provisionalRooms.length, 1);
  const [open] = provisionalRooms;
  assert.equal(open.id, 'b-open');
  assert.equal(open.name, 'Bodrum');
  assert.ok(open.detail.includes('doğrulanmadı'));
  assert.equal(open.cells.length, 3, 'açık alan batı/doğu/güney hücrelerinin tümü');
  const partitions = basement.rooms.filter((r) => /^Bodrum Alanı /.test(r.name));
  assert.equal(partitions.length, 0, 'bodrumda bölme/oda etiketi kalmamalı');
});

test('geçici alanlara uydurma işlev yüklenmez', () => {
  for (const room of basement.rooms) {
    for (const pattern of FORBIDDEN) {
      assert.ok(!pattern.test(room.name), `${room.id} adı işlev iddia ediyor: ${room.name}`);
    }
  }
  const labels = plan.doors.filter((d) => d.floorId === 'basement').map((d) => d.label);
  for (const label of labels) {
    for (const pattern of FORBIDDEN) {
      assert.ok(!pattern.test(label), `kapı etiketi işlev iddia ediyor: ${label}`);
    }
  }
  // r20 (kullanıcı kuralı): merdiven geçişi KAPI DEĞİL — kanatsız açık geçiş.
  // Bu yüzden bodrumda tek etiketli kapı kalır (BODRUM); merdiven bağlantısı
  // `p-b-stair` açık geçişiyle sağlanır.
  assert.deepEqual(labels.filter(Boolean).sort(), ['BODRUM']);
  const stairPassage = plan.doors.find((d) => d.id === 'p-b-stair');
  assert.ok(stairPassage, 'merdiven açık geçişi yok');
  assert.equal(stairPassage.type, 'passage');
  assert.equal(stairPassage.label, '');
});

test('bodrum eşyaları nötr: depo/tank eşyası yok', () => {
  const layout = buildFurnitureLayout(plan);
  const ids = new Set(provisionalRooms.map((r) => r.id));
  const items = layout.items.filter((item) => ids.has(item.roomId));
  assert.ok(items.length > 0, 'açık alan tamamen boş kalmamalı (nötr güvenlik donanımı)');
  for (const item of items) {
    assert.ok(
      ['bench', 'extinguisher'].includes(item.type),
      `${item.roomId}: işlev çağrıştıran eşya (${item.type})`
    );
  }
});

test('bodrum aydınlatması üst katlardan kısıtlı ama sıfır değil', () => {
  const profile = FLOOR_LIGHT_PROFILE.basement;
  assert.ok(profile.intensityScale < 1);
  assert.ok(profile.intensityScale >= 0.4, 'oynanabilirlik için tamamen karanlık olmamalı');
  assert.ok(profile.distanceScale >= 1);

  const avg = (floorId) => {
    const list = world.lights.filter((l) => l.floorId === floorId);
    return list.reduce((s, l) => s + l.intensity, 0) / list.length;
  };
  const basementAvg = avg('basement');
  assert.ok(basementAvg > 2, `bodrum çok karanlık: ${basementAvg.toFixed(2)}`);
  for (const other of ['ground', 'level-1', 'level-2']) {
    assert.ok(basementAvg < avg(other), `bodrum ${other} kadar parlak olmamalı`);
  }
});

test('bodrum yön levhaları var ve metinleri fiziksel yön tarifidir', () => {
  const wayfinding = world.signs.filter((s) => s.wayfinding);
  const basementSigns = wayfinding.filter((s) => s.position[1] < 0);
  assert.ok(basementSigns.length >= 3, 'bodrumda en az üç yön levhası olmalı');
  for (const sign of basementSigns) {
    assert.match(sign.text, /MERDİVEN/);
  }
});

test('bodrum girişinden dört alana yürüyüş var, duvardan geçiş yok', () => {
  const result = auditFloorAccess(plan, 'basement');
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.unreachable, []);
  for (const room of provisionalRooms) {
    const door = plan.doors.find((d) => d.floorId === 'basement' && d.center && d.id.includes(room.id.replace('b-', '')));
    // kapı kimliği deseni birebir olmayabilir; oda kapıları üzerinden kontrol edilir
    if (!door) continue;
    assert.ok(!result.unreachable.some((u) => u.id === door.id));
  }
});

test('HUD ve harita bodrumu "Bodrum" olarak gösterir', () => {
  const at = locator.locate(0, FLOOR_CONTRACT.basement.elevation + 0.05, -4.0);
  assert.equal(at.floorId, 'basement');
  assert.equal(at.floorLabel, 'Bodrum');
  assert.equal(locator.floorById('basement').label, 'Bodrum');
  const groundAt = locator.locate(0, 0.05, -4.0);
  assert.equal(groundAt.floorId, 'ground', 'aynı X/Z bodrumla karışmamalı');
});

test('bozuk bodrum verisi çökme üretmez', () => {
  const broken = {
    ...plan,
    floors: plan.floors.map((f) => (f.id === 'basement' ? { ...f, rooms: [] } : f)),
    floorsById: { ...plan.floorsById, basement: { ...basement, rooms: [] } }
  };
  const locator2 = createLocator(broken);
  const at = locator2.locate(0, -3.15, -4.0);
  assert.equal(at.room, null);
  assert.equal(at.floorLabel, 'Bodrum');
});
