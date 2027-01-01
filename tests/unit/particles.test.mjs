import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  PARTICLE_BUDGET,
  PARTICLE_KINDS,
  FADE_TO,
  planEmitters,
  createParticleBuffers,
  createRandom,
  stepParticles
} from '../../src/render/particles.js';
import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { QUALITY_PROFILES } from '../../src/config.js';

/**
 * ALAN 32 — Parçacıklar (toz / buhar / kar)
 *
 * Sözleşme: parçacık kaynakları dünyadan türetilir (pencere, sebil, avlu),
 * bütçe kalite profiline bağlıdır, çekirdek DOM/GPU bilmez ve deterministiktir.
 */

const plan = buildPlan();
const world = assembleWorld(plan);

test('bütçe profillere bağlı; düşük profilde hiç parçacık yok', () => {
  assert.equal(PARTICLE_BUDGET.low, 0);
  assert.equal(QUALITY_PROFILES.low.particles, PARTICLE_BUDGET.low);
  assert.equal(QUALITY_PROFILES.medium.particles, PARTICLE_BUDGET.medium);
  assert.equal(QUALITY_PROFILES.high.particles, PARTICLE_BUDGET.high);
  assert.deepEqual(planEmitters({ plan, world, budget: 0 }), []);
});

test('emitter kaynakları dünyadan: pencere, sebil, avlu', () => {
  const emitters = planEmitters({ plan, world, budget: 220 });
  const kinds = new Set(emitters.map((e) => e.kind));
  assert.deepEqual([...kinds].sort(), ['dust', 'snow', 'steam']);
  const dust = emitters.filter((e) => e.kind === 'dust');
  const steam = emitters.filter((e) => e.kind === 'steam');
  const snow = emitters.filter((e) => e.kind === 'snow');
  assert.ok(dust.length > 5, `toz emitter ${dust.length}`);
  // Buhar sayısı sebillerle birebir: uydurma konum yok.
  assert.equal(steam.length, world.kitPlacements.filter((p) => p.type === 'waterDispenser').length);
  // Kar yalnız avluda (site sınırları).
  assert.equal(snow.length, 1);
  assert.ok(snow[0].box.min[1] >= 0 && snow[0].box.max[1] <= 14);
  assert.ok(snow[0].box.min[0] < plan.site.xMin && snow[0].box.max[0] > plan.site.xMax);
  for (const emitter of emitters) {
    for (let axis = 0; axis < 3; axis += 1) assert.ok(emitter.box.max[axis] > emitter.box.min[axis]);
    assert.ok(emitter.count > 0);
  }
});

test('toplam parçacık bütçeyi aşmaz, tür payları tutarlı', () => {
  for (const budget of [120, 220, 420]) {
    const emitters = planEmitters({ plan, world, budget });
    const state = createParticleBuffers(emitters);
    assert.ok(state.total <= budget + 12, `bütçe ${budget} → ${state.total}`);
    assert.ok(state.total > budget * 0.8, `bütçe ${budget} → ${state.total}`);
    const counts = Object.fromEntries(state.buffers.map((b) => [b.kind, b.count]));
    for (const [kind, count] of Object.entries(counts)) {
      assert.ok(count > 0, `${kind} boş`);
      assert.ok(count <= budget * (PARTICLE_KINDS[kind].share + 0.1), `${kind} payı aşıldı`);
    }
  }
});

test('başlangıç konumları emitter kutusunun içinde ve renkler türden gelir', () => {
  const state = createParticleBuffers(planEmitters({ plan, world, budget: 220 }));
  for (const buffer of state.buffers) {
    const { min, max } = buffer.box;
    for (let i = 0; i < buffer.count; i += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = buffer.pos[i * 3 + axis];
        assert.ok(value >= min[axis] - 1e-3 && value <= max[axis] + 1e-3, `${buffer.kind} eksen ${axis}`);
      }
      assert.ok(Math.abs(buffer.color[i * 3] - buffer.spec.color[0]) < 1e-6);
    }
  }
});

test('deterministik: aynı tohum → aynı kare, farklı tohum → farklı', () => {
  const emitters = planEmitters({ plan, world, budget: 220 });
  const run = (seed) => {
    const state = createParticleBuffers(emitters, seed);
    for (let i = 0; i < 180; i += 1) stepParticles(state, 1 / 60);
    return state.buffers.map((b) => Array.from(b.pos));
  };
  assert.deepEqual(run(1337), run(1337));
  assert.notDeepEqual(run(1337), run(4242));
  // `createRandom` tohumlanabilir LCG: 0..1 aralığında ve tekrarlanabilir.
  const a = createRandom(7);
  const b = createRandom(7);
  const first = [a(), a(), a()];
  assert.deepEqual(first, [b(), b(), b()]);
  for (const value of first) assert.ok(value >= 0 && value < 1);
});

test('parçacıklar hacimden kaçmaz, kar zeminde yukarıdan yeniden doğar', () => {
  const state = createParticleBuffers(planEmitters({ plan, world, budget: 220 }));
  for (let frame = 0; frame < 900; frame += 1) stepParticles(state, 1 / 60);
  for (const buffer of state.buffers) {
    const { min, max } = buffer.box;
    for (let i = 0; i < buffer.count; i += 1) {
      const y = buffer.pos[i * 3 + 1];
      if (buffer.kind === 'snow') {
        assert.ok(y >= min[1] - 1e-3 && y <= max[1] + 1e-3, `kar y=${y}`);
      } else {
        assert.ok(y >= min[1] - 0.3 && y <= max[1] + 0.3, `${buffer.kind} y=${y}`);
      }
      assert.ok(Number.isFinite(buffer.pos[i * 3]) && Number.isFinite(y));
    }
  }
});

test('dt sınırlanır: 5 saniyelik kare sıçraması patlamaya yol açmaz', () => {
  // Tek zerre, uzun ömürlü ve yeniden doğmayacak şekilde kurulur; kare atlaması
  // 0,1 s'ye kırpılmalı (yoksa hızlı zerreler ışınlanır).
  const make = () => ({
    buffers: [
      {
        kind: 'steam',
        spec: PARTICLE_KINDS.steam,
        box: { min: [0, 1, 0], max: [0.2, 10, 0.2] },
        count: 1,
        pos: new Float32Array([0.1, 1.1, 0.1]),
        color: new Float32Array([1, 1, 1]),
        vel: new Float32Array([0, 0.5, 0]),
        age: new Float32Array([0]),
        life: new Float32Array([100]),
        phase: new Float32Array([0]),
        fade: new Float32Array([0]),
        rng: createRandom(1)
      }
    ]
  });
  const normal = make();
  stepParticles(normal, 0.1);
  const clamped = make();
  stepParticles(clamped, 5);
  const dy = clamped.buffers[0].pos[1] - 1.1;
  assert.ok(dy < 0.2, `sıçrama ${dy}`);
  assert.ok(Math.abs(dy - 0.05) < 0.02, `dy ${dy}`);
  assert.ok(Math.abs(normal.buffers[0].pos[1] - clamped.buffers[0].pos[1]) < 1e-6);
});

test('renk sönümlemesi: toz koyulaşır, kar gökyüzü rengine çekilir', () => {
  const state = createParticleBuffers(planEmitters({ plan, world, budget: 220 }));
  for (let frame = 0; frame < 60; frame += 1) stepParticles(state, 1 / 60);
  const dust = state.buffers.find((b) => b.kind === 'dust');
  const snow = state.buffers.find((b) => b.kind === 'snow');
  assert.ok(dust, 'toz arabelleği yok');
  assert.ok(snow, 'kar arabelleği yok');
  // Toz: yaşamın ortasına yakın zerreler tam parlaklıkta olmalı (0'dan büyük).
  let bright = 0;
  for (let i = 0; i < dust.count; i += 1) if (dust.color[i * 3] > 0.05) bright += 1;
  assert.ok(bright > 0, 'hiç görünür toz yok');
  // Kar: ölmek üzere olan zerre gökyüzü rengine yaklaşır (kırmızı kanal düşer).
  let nearSky = 0;
  for (let i = 0; i < snow.count; i += 1) {
    if (Math.abs(snow.color[i * 3] - FADE_TO[0]) < 0.05) nearSky += 1;
  }
  assert.ok(nearSky > 0, 'sönümleme çalışmıyor');
});

test('sarmalayıcı sözleşmesi: özel shader yok, dispose/materyal temizliği var', () => {
  const source = readFileSync(new URL('../../src/render/particles.js', import.meta.url), 'utf8');
  // Derleme hatası riski olan özel shader kullanılmıyor (GPU doğrulanamaz).
  assert.doesNotMatch(source, /ShaderMaterial/);
  assert.doesNotMatch(source, /onBeforeCompile/);
  // Yaşam döngüsü: geometri + materyal + sprite serbest bırakılır.
  assert.match(source, /geometry\.dispose\(\)/);
  assert.match(source, /material\.dispose\(\)/);
  assert.match(source, /sprite\.dispose\(\)/);
  // Ana döngüde her karede güncellenir; duraklatılmış karede kare zorlanmaz.
  const main = readFileSync(new URL('../../src/app/main.js', import.meta.url), 'utf8');
  assert.match(main, /particles\?\.update\(dt\)/);
  assert.doesNotMatch(main, /particles\?\.update\(dt\);[\s\S]{0,80}needsRender = true/);
});
