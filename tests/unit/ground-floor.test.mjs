import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createLocator } from '../../src/world/locate.js';
import { NPC_DEFINITIONS, DIALOGUES } from '../../src/world/npc-spec.js';
import { doorClearZones, innerBounds } from '../../src/world/furniture-layout.js';
import { createWalkField, walkableAt } from '../../src/world/circulation.js';

/**
 * ALAN 07 / 08 / 09 — ZEMİN KAT: KORİDOR, YEMEKHANE, MÜDÜR VE PERSONEL ODALARI
 *
 * Koridor uzun ve dar kalmalı; yemekhane sağda, yönetim solda okunmalı. Yemekhane
 * gerçek sofra donanımıyla dolu olmalı, Sefa tek tüccar olmalı ve iki ofis birbirinden
 * ayırt edilebilir kimlik taşımalı.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const ground = plan.floorsById.ground;
const locator = createLocator(plan);
const itemsOf = (roomId) => world.layout.items.filter((i) => i.roomId === roomId);
const countTypes = (items) => items.reduce((acc, i) => ({ ...acc, [i.type]: (acc[i.type] || 0) + 1 }), {});
const doorOf = (id) => plan.doors.find((d) => d.id === id);

test('07 — koridor uzun ve dar, yemekhane doğuda, yönetim batıda', () => {
  // Giriş holü de 'corridor' türünde; ölçülen ana koridorun kendisidir.
  const corridor = ground.rooms.find((r) => r.id === 'g-corridor');
  const width = corridor.bounds.maxX - corridor.bounds.minX;
  const depth = corridor.bounds.maxZ - corridor.bounds.minZ;
  assert.ok(depth / width > 4, `koridor oranı ${(depth / width).toFixed(1)} — uzun-dar olmalı`);
  assert.ok(width <= 3.0, 'koridor lobiye dönüşmemeli');

  const dining = ground.rooms.find((r) => r.id === 'g-dining');
  const director = ground.rooms.find((r) => r.id === 'g-director');
  const staff = ground.rooms.find((r) => r.id === 'g-staff');
  assert.ok(dining.bounds.minX > 0, 'yemekhane sağda (doğu) olmalı');
  assert.ok(director.bounds.maxX < 0, 'müdür odası solda (batı) olmalı');
  assert.ok(staff.bounds.maxX < 0, 'personel odası solda (batı) olmalı');
});

test('07 — yemekhane girişi geniş ve geçilebilir', () => {
  const door = doorOf('d-dining');
  assert.equal(door.type, 'double');
  assert.ok(door.width >= 1.6, `kapı genişliği ${door.width} m — geniş ve okunur olmalı`);
  const field = createWalkField(plan, 'ground');
  assert.ok(walkableAt(field, door.center.x + 0.35, door.center.z), 'kapı önü yürünebilir olmalı');
  assert.ok(walkableAt(field, door.center.x - 0.35, door.center.z), 'koridor tarafı yürünebilir olmalı');
});

test('07 — girişte yön levhaları okunur', () => {
  const texts = world.signs.map((s) => s.text);
  assert.ok(texts.includes('YEMEKHANE →'), 'yemekhane yönü levhası yok');
  assert.ok(texts.includes('← YÖNETİM'), 'yönetim yönü levhası yok');
});

test('08 — yemekhane 8 masa / 48 sandalye yoğunluğunda', () => {
  const counts = countTypes(itemsOf('g-dining'));
  assert.equal(counts.table, 8);
  assert.equal(counts.chair, 48);
  assert.ok(counts.tableware >= 8, 'her masada sofra donanımı olmalı');
  for (const type of ['counter', 'trayRail', 'waterDispenser', 'bin', 'extinguisher']) {
    assert.ok(counts[type] >= 1, `yemekhanede ${type} yok`);
  }
});

test('08 — sofra donanımı masanın üstünde, çarpışması yok', () => {
  const items = itemsOf('g-dining');
  const tables = items.filter((i) => i.type === 'table');
  const ware = items.filter((i) => i.type === 'tableware');
  assert.equal(ware.length, tables.length * 2);
  for (const item of ware) {
    assert.equal(item.solid, false, 'tabak/bardak çarpışma üretmemeli');
    assert.ok(item.lift >= 0.7, 'donanım masa üstünde durmalı');
    const table = tables.find(
      (t) => Math.abs(t.x - item.x) <= t.w / 2 + 0.1 && Math.abs(t.z - item.z) <= t.d / 2 + 0.1
    );
    assert.ok(table, `${item.id} masa üstünde değil`);
  }
});

test('08 — masa ve sandalyenin görseli ile çarpışması aynı ölçüde', () => {
  const items = itemsOf('g-dining').filter((i) => i.solid);
  assert.ok(items.length >= 56);
  for (const item of items) {
    const collider = world.colliders.find((c) => c.tag === `furniture:${item.id}`);
    assert.ok(collider, `${item.id} için çarpışma kutusu yok`);
    const width = collider.maxX - collider.minX;
    const depth = collider.maxZ - collider.minZ;
    assert.ok(Math.abs(width - item.w) < 0.05 || Math.abs(width - item.d) < 0.05, `${item.id} genişlik uyuşmuyor`);
    assert.ok(Math.abs(depth - item.d) < 0.05 || Math.abs(depth - item.w) < 0.05, `${item.id} derinlik uyuşmuyor`);
  }
});

test('08 — Sefa tek tüccar ve tezgâh durağı kapıdan ayrı', () => {
  const merchants = NPC_DEFINITIONS.filter((npc) => npc.role && /kantin|tüccar/i.test(npc.role));
  assert.equal(merchants.length, 1);
  assert.equal(merchants[0].id, 'sefa');

  // Yalnız Sefa'nın diyalog ağacında satın alma etkisi olabilir.
  for (const [npcId, tree] of Object.entries(DIALOGUES)) {
    const effects = JSON.stringify(tree);
    if (npcId === 'sefa') assert.ok(effects.includes('"buy"'));
    else assert.ok(!effects.includes('"buy"'), `${npcId} ticari satış yapıyor`);
  }

  const sefa = NPC_DEFINITIONS.find((n) => n.id === 'sefa');
  const station = sefa.stations._default;
  assert.equal(station.roomId, 'g-dining');
  const door = doorOf('d-dining');
  const distance = Math.hypot(station.x - door.center.x, station.z - door.center.z);
  assert.ok(distance > 1.5, `Sefa kapıya çok yakın: ${distance.toFixed(2)} m`);
  const overlapsTable = itemsOf('g-dining')
    .filter((i) => i.type === 'table')
    .some((t) => Math.abs(t.x - station.x) < t.w / 2 + 0.3 && Math.abs(t.z - station.z) < t.d / 2 + 0.3);
  assert.equal(overlapsTable, false, 'Sefa masanın içinde duruyor');
});

test('09 — müdür ve personel odaları ayrı kimlik taşır', () => {
  const director = countTypes(itemsOf('g-director'));
  const staff = countTypes(itemsOf('g-staff'));
  assert.ok(director.desk >= 1 && director.chair >= 3, 'müdür odası: masa + koltuk/misafir sandalyesi');
  assert.ok(director.nameplate >= 1, 'müdür odasında isimlik yok');
  assert.ok(director.wallClock >= 1, 'müdür odasında duvar saati yok');
  assert.ok(director.bookshelf >= 1, 'müdür odasında evrak rafı yok');

  // Görev 9: üç öğrenci masası yerine TEK personel masası + alet dolabı.
  assert.equal(staff.desk, 1, 'personel odasında tek personel masası olmalı');
  assert.ok(staff.locker >= 1, 'personel odasında alet/ekipman dolabı yok');
  assert.ok(staff.counter >= 1, 'personel odasında ekipman tezgâhı yok');
  assert.equal(staff.noticeboard, undefined, 'personel odasında havada pano olmamalı');
  assert.ok(staff.coatRack >= 1, 'personel odasında askılık yok');
  assert.ok(staff.wallClock >= 1, 'personel odasında duvar saati yok');

  assert.equal(director.coatRack, undefined, 'askılık yalnız personel odasında');
  assert.equal(staff.nameplate, undefined, 'isimlik yalnız müdür odasında');
});

test('09 — kapı açılma yayı mobilyayla çakışmıyor', () => {
  for (const roomId of ['g-director', 'g-staff', 'g-dining']) {
    const room = ground.rooms.find((r) => r.id === roomId);
    const zones = doorClearZones(plan, ground, room, innerBounds(plan, ground, room));
    const solids = itemsOf(roomId).filter((i) => i.solid);
    for (const item of solids) {
      for (const zone of zones) {
        const hit =
          item.x + item.w / 2 > zone.minX &&
          item.x - item.w / 2 < zone.maxX &&
          item.z + item.d / 2 > zone.minZ &&
          item.z - item.d / 2 < zone.maxZ;
        assert.equal(hit, false, `${roomId}: ${item.id} kapı yay alanında`);
      }
    }
  }
});

test('09 — oda adları locator tarafından bulunur', () => {
  const director = ground.rooms.find((r) => r.id === 'g-director');
  const staff = ground.rooms.find((r) => r.id === 'g-staff');
  for (const room of [director, staff]) {
    const x = (room.bounds.minX + room.bounds.maxX) / 2;
    const z = (room.bounds.minZ + room.bounds.maxZ) / 2;
    const at = locator.locate(x, 0.05, z);
    assert.equal(at.floorId, 'ground');
    assert.equal(at.room.id, room.id, `${room.id} bulunamadı`);
    assert.ok(at.roomName && at.roomName.length > 0);
  }
});
