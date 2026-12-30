import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildPlan } from '../../src/world/plan.js';
import { createLocator } from '../../src/world/locate.js';
import {
  FLOOR_CONTRACT,
  FLOOR_ORDER,
  SUB_AREAS,
  floorAtElevation,
  floorContract,
  floorLabel,
  floorOptions,
  subAreaFloor,
  validateFloors,
} from '../../src/data/floors.js';

/**
 * ALAN 04 — KAT SAYISI VE KAT ADLANDIRMA SÖZLEŞMESİ
 *
 * Dört ana seviye (bodrum, zemin, 1, 2) tek kaynaktan yönetilir. "3. Kat" ifadesi
 * beşinci kat üretmez; 2. kattaki `grade-12-wing` alt bölgesi olarak kalır.
 */

const plan = buildPlan();
const locator = createLocator(plan);

test('plan dört katı sözleşmeye uygun üretir', () => {
  assert.equal(plan.floors.length, 4);
  assert.deepEqual(plan.floorContractProblems, []);
  assert.deepEqual(
    plan.floors.map((f) => f.id),
    FLOOR_ORDER
  );
  assert.deepEqual(
    plan.floors.map((f) => f.elevation),
    [-3.2, 0, 3.2, 6.4]
  );
});

test('kat kimlikleri, etiketleri ve kotları sözleşmeden gelir', () => {
  for (const floor of plan.floors) {
    const contract = FLOOR_CONTRACT[floor.id];
    assert.equal(floor.label, contract.label);
    assert.equal(floor.shortLabel, contract.shortLabel);
  }
  assert.equal(floorLabel('basement'), 'Bodrum');
  assert.equal(floorLabel('ground'), 'Giriş Katı');
  assert.equal(floorLabel('level-2'), '2. Kat');
  assert.equal(floorLabel('level-3'), null, 'üçüncü kat sözleşmede yok');
});

test('harita yalnız dört kat seçeneği sunar', () => {
  const options = floorOptions();
  assert.equal(options.length, 4);
  assert.deepEqual(
    options.map((o) => o.id),
    FLOOR_ORDER
  );
  assert.ok(!options.some((o) => /3\.\s*kat/i.test(o.label)));

  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const buttons = [...html.matchAll(/data-floor="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(buttons, FLOOR_ORDER, 'statik harita düğmeleri sözleşmeyle aynı olmalı');
});

test('aynı X/Z farklı ayak kotunda ayrı kat verir', () => {
  const x = 0.4;
  const z = 4.0;
  const seen = new Map();
  for (const floor of plan.floors) {
    const at = locator.locate(x, floor.elevation + 0.05, z);
    assert.equal(at.floorId, floor.id, `${floor.id} kotunda yanlış kat`);
    assert.ok(!seen.has(at.floorId));
    seen.set(at.floorId, true);
  }
  assert.equal(seen.size, 4);
});

test('kat bulucu kot aralığını ve boşluğu doğru yönetir', () => {
  assert.equal(floorAtElevation(0.1).id, 'ground');
  assert.equal(floorAtElevation(3.4).id, 'level-1');
  assert.equal(floorAtElevation(12.0), null, 'tanımsız yükseklik kat uydurmaz');
  assert.equal(floorContract('roof'), null);
});

test('12. sınıf alanı alt bölgedir, beşinci kat değil', () => {
  const wing = SUB_AREAS['grade-12-wing'];
  assert.equal(wing.floorId, 'level-2');
  assert.equal(wing.raisesFloorCount, false);
  assert.equal(subAreaFloor('grade-12-wing'), 'level-2');
  assert.ok(!/^3\.\s*Kat$/.test(wing.label));
  assert.equal(plan.subAreas['grade-12-wing'].floorId, 'level-2');
});

test('etiket ve kot sözleşmeden saparsa denetim yakalar', () => {
  const wrongLabel = plan.floors.map((f) => ({ ...f, label: f.id === 'level-2' ? '3. Kat' : f.label }));
  assert.ok(validateFloors(wrongLabel).some((p) => p.includes('etiket')));

  const wrongElevation = plan.floors.map((f) => ({ ...f, elevation: f.elevation + 0.5 }));
  assert.ok(validateFloors(wrongElevation).some((p) => p.includes('kot')));

  assert.ok(validateFloors(plan.floors.slice(0, 3)).some((p) => p.includes('kat sayısı')));
  assert.ok(validateFloors([...plan.floors, { ...plan.floors[3], id: 'level-3', elevation: 9.6 }]).some((p) => p.includes('sözleşmede olmayan')));
});

test('bina verisi kat etiketlerini elle yazmaz', () => {
  const source = readFileSync(new URL('../../src/data/building.js', import.meta.url), 'utf8');
  assert.ok(source.includes("from './floors.js'"));
  assert.ok(!/label: '1\. Kat'/.test(source));
  assert.ok(!/label: 'Giriş Katı'/.test(source));
  const mapSource = readFileSync(new URL('../../src/ui/map.js', import.meta.url), 'utf8');
  assert.ok(mapSource.includes('floorOptions'));
  assert.ok(!/level-3/.test(mapSource));
});
