import test from 'node:test';
import assert from 'node:assert/strict';

import {
  boxTriangles,
  buildTriangleSoup,
  buildBvh,
  occluded,
  traceClosest,
  goldenDirection,
  hemisphereDirection
} from '../../src/render/raytracer.js';

/**
 * ALAN 32 — Işın izleme çekirdeği (BVH)
 *
 * Sözleşme: ışın–kutu/üçgen testleri doğru, BVH ile düz liste **aynı** sonucu
 * vermeli, tüm yön üreticileri deterministik ve birim uzunlukta.
 */

const BOX = { min: [-1, -1, -1], max: [1, 1, 1] };

function soupOf(boxes) {
  return buildTriangleSoup(boxes);
}

test('boxTriangles 12 üçgen ve kutunun sınırlarını üretir', () => {
  const out = boxTriangles(BOX, { positions: [], colors: [] });
  assert.equal(out.positions.length, 36 * 3);
  assert.equal(out.colors.length, 12 * 3);
  const xs = [];
  for (let i = 0; i < out.positions.length; i += 3) xs.push(out.positions[i]);
  assert.equal(Math.min(...xs), -1);
  assert.equal(Math.max(...xs), 1);
});

test('dışarıdan içeri ışın kutuya çarpar, ters yön ıskalar', () => {
  const bvh = buildBvh(soupOf([BOX]));
  assert.equal(bvh.count, 12);
  assert.equal(occluded(bvh, [-5, 0, 0], [1, 0, 0]), true);
  assert.equal(occluded(bvh, [-5, 0, 0], [-1, 0, 0]), false);
  assert.equal(occluded(bvh, [0, 5, 0], [0, -1, 0]), true);
});

test('kutu içinden dışarı ışın örtülür, teğet ışın ıskalar', () => {
  const bvh = buildBvh(soupOf([BOX]));
  assert.equal(occluded(bvh, [0, 0, 0], [0, 0, 1]), true); // içeriden
  // Tam yüz düzleminde (y = 1) ilerleyen ışın: iç kısımdan geçmez → ıskalar.
  assert.equal(occluded(bvh, [-5, 1.0001, 0], [1, 0, 0]), false);
  // Yüzün 1 mm üstündeki paralel ışın da ıskalar (teğet payı).
  assert.equal(occluded(bvh, [-5, 1.5, 0], [1, 0, 0]), false);
});

test('maxDistance sınırı saygı görür', () => {
  const bvh = buildBvh(soupOf([{ min: [4.5, -1, -1], max: [5.5, 1, 1] }]));
  assert.equal(occluded(bvh, [0, 0, 0], [1, 0, 0], 4), false);
  assert.equal(occluded(bvh, [0, 0, 0], [1, 0, 0], 5.5), true);
  assert.equal(occluded(bvh, [0, 0, 0], [1, 0, 0], Infinity), true);
});

test('traceClosest mesafe, normal ve renk döndürür', () => {
  const bvh = buildBvh(soupOf([{ min: [-1, -1, -1], max: [1, 1, 1], color: [1, 0.5, 0.25] }]));
  const hit = traceClosest(bvh, [-5, 0, 0], [1, 0, 0]);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 4) < 1e-4, `t=${hit.t}`);
  assert.ok(Math.abs(Math.abs(hit.normal[0]) - 1) < 1e-4, `normal=${hit.normal}`);
  assert.deepEqual(hit.color, [1, 0.5, 0.25]);
  assert.equal(traceClosest(bvh, [-5, 0, 0], [-1, 0, 0]), null);
});

test('BVH ile düz liste taraması 500 rastgele ışında aynı sonucu verir', () => {
  // Deterministik sahte rastgelelik (LCG).
  let state = 12345;
  const rnd = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const boxes = [];
  for (let i = 0; i < 40; i += 1) {
    const cx = -6 + rnd() * 12;
    const cy = rnd() * 4;
    const cz = -6 + rnd() * 12;
    boxes.push({ min: [cx - 0.5, cy, cz - 0.5], max: [cx + 0.5, cy + 1, cz + 0.5] });
  }
  const soup = soupOf(boxes);
  const bvh = buildBvh(soup, { leafSize: 4 });
  const flat = buildBvh(soup, { leafSize: 100000 }); // tek yaprak = kaba kuvvet
  let hits = 0;
  for (let i = 0; i < 500; i += 1) {
    const origin = [-10 + rnd() * 20, rnd() * 5, -10 + rnd() * 20];
    const d = goldenDirection(i, 500);
    const a = occluded(bvh, origin, d, 12);
    const b = occluded(flat, origin, d, 12);
    assert.equal(a, b, `ışın ${i} uyuşmazlığı`);
    if (a) hits += 1;
  }
  // Test anlamlı olsun: ışınların bir kısmı isabet etmeli.
  assert.ok(hits > 20 && hits < 480, `isabet ${hits}`);
});

test('yön üreticileri deterministik, birim uzunlukta ve yarıkürede', () => {
  for (let i = 0; i < 8; i += 1) {
    const d = goldenDirection(i, 8);
    assert.deepEqual(goldenDirection(i, 8), d);
    assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9);
  }
  const normal = [0, 1, 0];
  for (let i = 0; i < 8; i += 1) {
    const h = hemisphereDirection(i, 8, normal);
    assert.ok(Math.abs(Math.hypot(...h) - 1) < 1e-9);
    // Normalin üst yarıküresinde olmalı.
    assert.ok(h[1] >= -1e-9, `h=${h}`);
    assert.ok(h[1] > 0, `h=${h}`);
  }
});

test('boş sahne güvenli: BVH boş, sorgular false/null', () => {
  const soup = soupOf([]);
  assert.equal(soup.count, 0);
  const bvh = buildBvh(soup);
  assert.equal(bvh.count, 0);
  assert.equal(occluded(bvh, [0, 0, 0], [1, 0, 0]), false);
  assert.equal(traceClosest(bvh, [0, 0, 0], [1, 0, 0]), null);
});
