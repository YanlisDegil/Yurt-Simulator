import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';

/**
 * ALAN 32 — Merdiven fiziği: basamaklar tırmanılabilir, çevre duvarları
 * oyuncuyu durdurur ve baş üstü boşluğu yeterlidir.
 *
 * Kullanıcı şikâyeti: "merdivenlere çıkarken zemin ya da duvar var ama içinden
 * geçerek çıkıyoruz". Burada oyuncu kapsülü gerçek `physics` dünyasında
 * yürütülür; hiçbir adımda katı kutu içinden geçilmediği doğrulanır.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });

const RADIUS = 0.3;
const HEIGHT = 1.7;

/** Kapsülü verilen yönde yürütür; zeminin içinden geçip geçmediğini döndürür. */
function walk(start, dx, dz, steps) {
  const state = { x: start.x, y: start.y, z: start.z, vy: 0 };
  const penetrations = [];
  const floors = new Set();
  for (let i = 0; i < steps; i += 1) {
    const moved = physics.moveHorizontal(state, dx, dz, RADIUS, HEIGHT, 0.35);
    state.x = moved.x;
    state.y = moved.y;
    state.z = moved.z;
    const vertical = physics.moveVertical(state, 1 / 60, 18, 5, RADIUS, HEIGHT);
    state.y = vertical.y;
    state.vy = vertical.vy;
    if (vertical.floor) floors.add(vertical.floor.tag);
    // Basamak/rıht yüksekliği (0.2 m) tırmanılabilir kabul edilir: kapsülün alt
    // kısmı bir sonraki rıhta değebilir. Duvar/gövde gibi 0.35 m'den yüksek
    // engeller ise asla içinden geçilemez.
    const solid = physics.overlapsSolid(state.x, state.y, state.z, RADIUS, HEIGHT, 0.35);
    if (solid) penetrations.push({ i, ...state, tag: solid.tag });
  }
  return { state, floors, penetrations };
}

test('merdiven tırmanışı: hiçbir katı kutunun içinden geçilmiyor', () => {
  const stair = plan.stairs.find((s) => s.id === 'stair-main-ground-1');
  assert.ok(stair, 'ana merdiven bulunamadı');

  // Doğu kolu boyunca yukarı (z ekseni negatif yön), sonra sahanlığa, sonra
  // batı kolu boyunca yukarı (z ekseni pozitif yön).
  const east = walk({ x: 3.7, y: 0, z: -10.4 }, 0, -0.02, 260);
  assert.deepEqual(east.penetrations, [], 'doğu kolunda duvar/zemin içinden geçildi');
  assert.ok(
    [...east.floors].some((tag) => tag.includes(':east:')),
    'doğu kolu basamaklarına basılmadı'
  );
  assert.ok(
    [...east.floors].some((tag) => tag.includes(':landing')),
    'sahanlığa ulaşılamadı'
  );

  const west = walk({ x: 1.3, y: 1.6, z: -13.3 }, 0, 0.02, 260);
  assert.deepEqual(west.penetrations, [], 'batı kolunda duvar/zemin içinden geçildi');
  assert.ok(
    [...west.floors].some((tag) => tag.includes(':west:')),
    'batı kolu basamaklarına basılmadı'
  );
  assert.ok(
    west.state.y > stair.lowerElevation + 1.0,
    `batı kolunda yükselmedi (y=${west.state.y.toFixed(2)})`
  );
  assert.ok(Number.isFinite(west.state.y), 'y NaN oldu');
});

test('merdiven çevresi duvarlarla kapalı (yanlardan geçilmiyor)', () => {
  // Doğu kolu: +x yönünde duvara doğru yürü — sahanlık dışına çıkmamalı.
  const east = walk({ x: 4.2, y: 0.8, z: -11.36 }, 0.02, 0, 200);
  assert.ok(east.state.x < 4.82, `doğu duvarından geçildi (x=${east.state.x.toFixed(2)})`);

  // Sahanlık kuzey ucu: -z yönünde dış duvara doğru yürü.
  const north = walk({ x: 2.5, y: 1.6, z: -13.2 }, 0, -0.02, 200);
  assert.ok(north.state.z > -13.84, `kuzey duvarından geçildi (z=${north.state.z.toFixed(2)})`);
  assert.equal(physics.isFree(2.5, 1.6, -14.3, RADIUS, HEIGHT), false, 'sahanlık kuzeyinde duvar yok');
});

test('her basamakta baş üstü boşluğu yeterli', () => {
  for (const stair of plan.stairs) {
    for (const step of stair.steps) {
      const rect = step.rect;
      const cz = (rect.minZ + rect.maxZ) / 2;
      for (const fraction of [0.2, 0.5, 0.8]) {
        const cx = rect.minX + (rect.maxX - rect.minX) * fraction;
        const ceiling = physics.ceilingAt(cx, cz, step.topY, RADIUS);
        const clearance = ceiling - step.topY;
        assert.ok(
          clearance >= HEIGHT,
          `${stair.id} ${step.flight}:${step.index} baş üstü boşluğu ${clearance.toFixed(2)} m < ${HEIGHT} m`
        );
      }
    }
  }
});
