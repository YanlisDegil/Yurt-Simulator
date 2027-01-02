import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SCULPT_MASSES,
  SCULPT_CREASES,
  SCULPT_DETAIL,
  SCULPT_BUDGETS,
  sculptMassOffset,
  sculptDetailHeight,
  faceSpaceFromUV,
  bakeSculptNormalMap,
  applySculpt
} from '../../src/world/npc-sculpt.js';
import { buildHeadGeometry, HEAD_BUDGET } from '../../src/world/npc-geometry.js';
import { encodePng, decodePng } from '../../tools/assets/png.mjs';

/**
 * ALAN — DİJİTAL HEYKEL (r14)
 *
 * Kullanıcı isteği: "Digital sculpting yap" → NPC'ler heykel kalitesine.
 * Bu testler heykel katmanının **sınırlarını ve tutarlılığını** kilitler:
 * fırçalar simetrik ve bütçe içinde, normal map gerçekten detay taşıyor,
 * harita kafa UV'siyle aynı uzayda, PNG kayıpsız.
 */

const head = buildHeadGeometry({});
const map = bakeSculptNormalMap({});

test('heykel: fırçalar bütçe içinde ve iki taraf simetrik', () => {
  for (const feature of [...SCULPT_MASSES, ...SCULPT_CREASES]) {
    assert.ok(
      Math.abs(feature.amplitude) <= SCULPT_BUDGETS.maxBrushAmplitude,
      `${feature.name}: ${feature.amplitude} m (bütçe ${SCULPT_BUDGETS.maxBrushAmplitude})`
    );
    assert.ok(feature.ru > 0 && feature.rv > 0, `${feature.name}: yarıçap`);
    assert.ok(feature.u >= 0, `${feature.name}: u negatif olmamalı (ayna |u| üzerinden)`);
    if (feature.mirror) {
      // Ayna simetrisi: sol ve sağ aynı büyüklükte itme almalı.
      const right = sculptMassOffset(feature.u, feature.v, 1);
      const left = sculptMassOffset(-feature.u, feature.v, 1);
      assert.ok(Math.abs(right - left) < 1e-9, `${feature.name}: simetri bozuk`);
    }
  }
  assert.ok(SCULPT_MASSES.length >= 12, 'heykel kütlesi sayısı az');
  assert.ok(SCULPT_CREASES.length >= 8, 'ince detay fırçası sayısı az');
});

test('heykel: yüz uzayı yerleşimi — kaş gözün üstünde, dudak ağzın altında, kulak yanda', () => {
  // Burun sırtı yüzün ortasında ve öne doğru en güçlü itme.
  const nose = sculptMassOffset(0, 0.02, 1);
  assert.ok(nose > 0.008, `burun itmesi ${nose.toFixed(4)} m`);
  // Ense tarafında (w < 0) yüz kütleleri olmamalı.
  const back = sculptMassOffset(0, 0.02, -1);
  assert.ok(Math.abs(back) < 0.002, `ense itmesi ${back.toFixed(4)} m`);
  // Kaş bandı göz hattının üstünde, dudak bandı altında.
  const brow = SCULPT_MASSES.find((f) => f.name === 'browRidge');
  const lip = SCULPT_MASSES.find((f) => f.name === 'upperLip');
  assert.ok(brow.v > 0.15 && lip.v < -0.2, 'dikey sıralama');
  // Kulak yan yüzeyde: |w| büyükken sönümlenir.
  const earFront = sculptMassOffset(0.93, 0.06, 0.9);
  const earSide = sculptMassOffset(0.93, 0.06, 0);
  assert.ok(earSide > earFront, 'kulak ön yüze taşıyor');
});

test('heykel: detay yükseklik alanı sınırlı, sonlu ve süreklilik taşıyor', () => {
  let max = 0;
  for (let i = 0; i <= 200; i += 1) {
    for (let j = 0; j <= 200; j += 1) {
      const s = i / 200;
      const t = j / 200;
      const face = faceSpaceFromUV(s, t);
      const height = sculptDetailHeight(face.u, face.v, face.w);
      assert.ok(Number.isFinite(height), `yükseklik NaN (${s}, ${t})`);
      max = Math.max(max, Math.abs(height));
    }
  }
  assert.ok(max <= SCULPT_BUDGETS.maxDetailHeight, `detay ${max.toFixed(4)} m (bütçe ${SCULPT_BUDGETS.maxDetailHeight})`);
  assert.ok(max > 0.0005, 'detay neredeyse yok');
  // UV dikişi ensede: s = 0 ve s = 1 aynı noktayı vermeli.
  const seamA = faceSpaceFromUV(0, 0.5);
  const seamB = faceSpaceFromUV(1, 0.5);
  assert.ok(Math.abs(seamA.u - seamB.u) < 1e-6 && Math.abs(seamA.w - seamB.w) < 1e-6, 'UV dikişi süreksiz');
  // s = 0.5 yüzün önü (+z).
  const front = faceSpaceFromUV(0.5, 0.5);
  assert.ok(front.w > 0.99, 'UV ortası yüzün önü değil');
});

test('normal map: 256², birim normaller, gerçek eğim ve sol-sağ simetri', () => {
  assert.equal(map.width, SCULPT_BUDGETS.normalMapSize);
  assert.equal(map.height, SCULPT_BUDGETS.normalMapSize);
  assert.equal(map.data.length, map.width * map.height * 4);

  let badNormals = 0;
  let maxSlope = 0;
  let tilted = 0;
  for (let i = 0; i < map.data.length; i += 4) {
    assert.equal(map.data[i + 3], 255, 'alfa');
    const x = (map.data[i] / 255) * 2 - 1;
    const y = (map.data[i + 1] / 255) * 2 - 1;
    const z = (map.data[i + 2] / 255) * 2 - 1;
    const length = Math.hypot(x, y, z);
    if (Math.abs(length - 1) > 0.05) badNormals += 1;
    const slope = Math.hypot(x, y) / Math.max(z, 1e-3);
    maxSlope = Math.max(maxSlope, slope);
    if (slope > 0.05) tilted += 1;
  }
  assert.equal(badNormals, 0, `${badNormals} teksel birim normal değil`);
  assert.ok(maxSlope > 0.2, `en büyük eğim ${maxSlope.toFixed(3)} — harita fazla düz`);
  assert.ok(tilted > map.data.length / 4 * 0.2, 'haritanın çoğu düz (detay yok)');
  assert.ok(Math.abs(map.mean[2] - 1) < 0.02, 'ortalama normal ileri bakmıyor');

  // Yüz simetrisi: s ve (1 - s) çevresinde eğim büyüklüğü yakın olmalı (yüzün önü).
  const size = map.width;
  const slopeAt = (col, row) => {
    const i = (row * size + col) * 4;
    return Math.hypot((map.data[i] / 255) * 2 - 1, (map.data[i + 1] / 255) * 2 - 1);
  };
  let diff = 0;
  let count = 0;
  for (let row = 60; row < 210; row += 1) {
    for (let col = 78; col < 128; col += 1) {
      const mirror = size - 1 - col;
      diff += Math.abs(slopeAt(col, row) - slopeAt(mirror, row));
      count += 1;
    }
  }
  assert.ok(diff / count < 0.12, `yüz simetrisi zayıf (ortalama fark ${(diff / count).toFixed(3)})`);
});

test('normal map deterministik (aynı girdi → bayt bayt aynı çıktı)', () => {
  const again = bakeSculptNormalMap({});
  assert.deepEqual(again.data, map.data);
});

test('PNG: kayıpsız gidiş-dönüş, imza, IHDR boyutu ve determinizm', () => {
  const buffer = encodePng(map.width, map.height, map.data);
  assert.deepEqual([...buffer.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(buffer.toString('ascii', 12, 16), 'IHDR');
  const decoded = decodePng(buffer);
  assert.equal(decoded.width, map.width);
  assert.equal(decoded.height, map.height);
  assert.deepEqual(Buffer.from(decoded.data), Buffer.from(map.data));
  assert.deepEqual(encodePng(map.width, map.height, map.data), buffer, 'PNG çıktısı değişken');
  assert.ok(buffer.length < 200 * 1024, `${(buffer.length / 1024).toFixed(0)} KB — bütçe 200 KB`);
  assert.throws(() => encodePng(4, 4, new Uint8Array(10)), /piksel uzunluğu/);
});

test('kafa: heykel uygulanmış, UV + teğet taşıyor, üçgen sayısı değişmiyor', () => {
  const plain = buildHeadGeometry({ sculpt: false });
  assert.equal(head.triCount, plain.triCount, 'heykel üçgen sayısını değiştirmemeli');
  assert.equal(head.uvs.length, (head.positions.length / 3) * 2);
  assert.equal(head.tangents.length, (head.positions.length / 3) * 4);
  assert.ok(head.triCount <= HEAD_BUDGET.maxTriangles, `${head.triCount} > ${HEAD_BUDGET.maxTriangles}`);
  assert.ok(head.sculpt.movedVertices > 300, `heykel ${head.sculpt.movedVertices} vertex'e dokundu`);
  assert.ok(head.sculpt.maxOffset <= SCULPT_BUDGETS.maxTotalOffset, `en büyük itme ${head.sculpt.maxOffset}`);
  assert.ok(head.sculpt.maxOffset > 0.01, 'heykel itmesi çok küçük (yüz düz kalır)');

  // Heykel gerçekten silüeti değiştirdi: burun ucunda dışa taşma olmalı.
  const noseBase = Math.max(...plain.positions.filter((_, i) => i % 3 === 2));
  const noseSculpt = Math.max(...head.positions.filter((_, i) => i % 3 === 2));
  assert.ok(noseSculpt > noseBase + 0.004, `burun ${(noseSculpt - noseBase).toFixed(4)} m dışa çıkmadı`);

  // Teğetler birim ve el kuralı işareti ±1.
  for (let v = 0; v < head.vertexCount; v += 1) {
    const length = Math.hypot(head.tangents[v * 4], head.tangents[v * 4 + 1], head.tangents[v * 4 + 2]);
    assert.ok(Math.abs(length - 1) < 1e-3, `teğet ${v} birim değil (${length})`);
    assert.ok(Math.abs(Math.abs(head.tangents[v * 4 + 3]) - 1) < 1e-6, `el kuralı ${v}`);
    const dot =
      head.tangents[v * 4] * head.normals[v * 3] +
      head.tangents[v * 4 + 1] * head.normals[v * 3 + 1] +
      head.tangents[v * 4 + 2] * head.normals[v * 3 + 2];
    assert.ok(Math.abs(dot) < 1e-3, `teğet normalden arındırılmamış (${dot})`);
  }
  // UV aralığı ve dikişin ensede olması (yüzün ortasında dikiş yok).
  for (let v = 0; v < head.vertexCount; v += 1) {
    const u = head.uvs[v * 2];
    const t = head.uvs[v * 2 + 1];
    assert.ok(u >= 0 && u <= 1 && t >= 0 && t <= 1, `UV aralık dışı (${u}, ${t})`);
  }
});

test('applySculpt: yalnız maske içindeki vertexleri iter, NaN üretmez', () => {
  // Tepe (crown) ve ense: fırça kuyrukları 0.1 mm'nin altında kalmalı.
  const positions = [0, 0.125, 0, 0, 0, -0.105];
  const normals = [0, 1, 0, 0, 0, -1];
  const result = applySculpt({ positions, normals }, { rx: 0.095, ry: 0.125, rz: 0.105 });
  assert.equal(result.positions.length, positions.length);
  assert.ok(Math.abs(result.maxOffset) < 0.0001, `tepe ${result.maxOffset}`);
  assert.ok(Math.abs(result.minOffset) < 0.0001, `ense ${result.minOffset}`);
  assert.equal(result.positions[5], -0.105, 'ense vertexi kaydı');
  // Ön yüzdeki burun noktası dışa itilmeli.
  const front = applySculpt(
    { positions: [0, 0.02, 0.105], normals: [0, 0, 1] },
    { rx: 0.095, ry: 0.125, rz: 0.105 }
  );
  assert.equal(front.movedVertices, 1);
  assert.ok(front.maxOffset > 0.005, `burun itmesi ${front.maxOffset}`);
  assert.ok(front.positions[2] > 0.105, 'vertex dışa taşmadı');
  for (const value of front.positions) assert.ok(Number.isFinite(value));
});

test('heykel: gözenek gürültüsü deterministik ve yüksek frekanslı', () => {
  // Aynı (u, v) her zaman aynı yükseklik; komşu noktalar farklı (gürültü canlı).
  const base = sculptDetailHeight(0.1, 0.55, 1);
  assert.equal(sculptDetailHeight(0.1, 0.55, 1), base);
  let different = 0;
  for (let i = 1; i <= 20; i += 1) {
    if (Math.abs(sculptDetailHeight(0.1 + i * 0.003, 0.55, 1) - base) > 1e-6) different += 1;
  }
  assert.ok(different > 12, 'yükseklik alanı yüksek frekanslı değil');
  assert.ok(SCULPT_DETAIL.poreFrequency > 10);
});
