import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';

/**
 * SÜPÜRGELİK (skirting) DENETİMİ.
 *
 * Bordür, duvarın iç yüzünden dışarıda durmalı, zemin kaplamasıyla aynı düzleme
 * gelmemeli ve **kapı/geçiş açıklıklarını kesmemeli**. Aksi hâlde kapıdan geçen
 * oyuncu eşiğinde havada duran bir tahta görür.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const SKIRT_HEIGHT = 0.09;

const skirts = world.parts.filter(
  (part) => part.mat === 'trim' && part.kind === 'box' && Math.abs(part.s[1] - SKIRT_HEIGHT) < 1e-6
);

function boxOf(part) {
  const [x, y, z] = part.c;
  const [w, h, d] = part.s;
  return { minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2 };
}

test('süpürgelik her katta var, ölçüsü sabit', () => {
  assert.ok(skirts.length > 150, `süpürgelik ${skirts.length}`);
  const floors = new Set();
  for (const skirt of skirts) {
    const box = boxOf(skirt);
    assert.ok(Math.abs(box.maxY - box.minY - SKIRT_HEIGHT) < 1e-6);
    const floor = plan.floors.find((entry) => Math.abs(entry.elevation + 0.001 - box.minY) < 0.01);
    assert.ok(floor, `süpürgelik kat kotuna oturmuyor (${box.minY})`);
    floors.add(floor.id);
  }
  assert.equal(floors.size, 4, `kat sayısı ${floors.size}`);
});

test('süpürgelik kapı/geçiş açıklıklarını kesmez', () => {
  let checked = 0;
  for (const door of plan.doors) {
    const reachesDoor = Math.abs(door.height) > 0.09; // tüm kapılar
    if (!reachesDoor) continue;
    const floor = plan.floorsById[door.floorId];
    const yTop = floor.elevation + 0.12;
    const yBottom = floor.elevation - 0.02;
    for (const skirt of skirts) {
      const box = boxOf(skirt);
      if (box.maxY < yBottom || box.minY > yTop) continue;
      // Kapı açıklığı dikdörtgeni (duvar kalınlığı kadar)
      const half = door.wallThickness / 2 + 0.02;
      const opening =
        door.wallDir === 'x'
          ? {
              minX: door.openingStart,
              maxX: door.openingEnd,
              minZ: door.line - half,
              maxZ: door.line + half
            }
          : {
              minX: door.line - half,
              maxX: door.line + half,
              minZ: door.openingStart,
              maxZ: door.openingEnd
            };
      const overlapX = Math.min(box.maxX, opening.maxX) - Math.max(box.minX, opening.minX);
      const overlapZ = Math.min(box.maxZ, opening.maxZ) - Math.max(box.minZ, opening.minZ);
      // Kenar bordürü kapı kasasına 2 cm'ye kadar yaslanabilir (gerçek detayda
      // kasa da 1.8 cm dışarı taşar); bir açıklığı gerçekten kesmesi yasak.
      assert.ok(
        overlapX <= 0.021 || overlapZ <= 0.021,
        `süpürgelik kapı açıklığını kesiyor (${door.id}): ${overlapX.toFixed(3)}×${overlapZ.toFixed(3)}`
      );
      checked += 1;
    }
  }
  assert.ok(checked > 50, `denetlenen eşleşme ${checked}`);
});

test('süpürgelik zeminin 1 mm üstünde başlar (çakışma yok)', () => {
  for (const skirt of skirts) {
    const box = boxOf(skirt);
    const floor = plan.floors.find((entry) => Math.abs(entry.elevation + 0.001 - box.minY) < 0.01);
    const gap = box.minY - floor.elevation;
    assert.ok(gap >= 0.0005 && gap <= 0.005, `zemin boşluğu ${gap}`);
  }
});

test('süpürgelik duvar hacminin içine gömülmez', () => {
  const walls = world.parts.filter(
    (part) =>
      part.kind === 'box' &&
      !part.rot &&
      ['wall', 'wallAccent', 'wallAccentWarm', 'facade'].includes(part.mat) &&
      part.s[1] > 1.5
  );
  let deep = 0;
  for (const skirt of skirts) {
    const box = boxOf(skirt);
    for (const wall of walls) {
      const wb = boxOf(wall);
      if (box.maxY > wb.maxY || box.minY < wb.minY) continue;
      const overlapX = Math.min(box.maxX, wb.maxX) - Math.max(box.minX, wb.minX);
      const overlapZ = Math.min(box.maxZ, wb.maxZ) - Math.max(box.minZ, wb.minZ);
      if (overlapX > 0.004 && overlapZ > 0.004) deep += 1;
    }
  }
  assert.equal(deep, 0, `duvar içine gömülen süpürgelik: ${deep}`);
});
