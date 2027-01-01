import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HEAD_MORPH_NAMES,
  HEAD_BUDGET,
  buildHeadGeometry,
  buildBodySegments,
  expressionWeights
} from '../../src/world/npc-geometry.js';
import { PALETTE } from '../../src/render/palette.js';
import { buildKitGeometry } from '../../src/world/kit-geometry.js';

const head = buildHeadGeometry({ skin: 'skin', hair: 'hair' });

test('kafa: bütçe içinde, geçerli indeksler, sonlu değerler', () => {
  assert.ok(head.triCount <= HEAD_BUDGET.maxTriangles, `${head.triCount} üçgen`);
  assert.ok(head.triCount > 200, 'çok düşük detay');
  assert.equal(head.morphTargets.length, HEAD_BUDGET.morphTargets);
  assert.equal(new Set(HEAD_MORPH_NAMES).size, HEAD_MORPH_NAMES.length, 'hedef isimleri tekrar ediyor');
  assert.ok(HEAD_MORPH_NAMES.length >= 20 && HEAD_MORPH_NAMES.length <= 30, 'blendshape bütçesi 20–30');
  const vertexCount = head.positions.length / 3;
  assert.equal(head.colors.length, head.positions.length);
  assert.equal(head.normals.length, head.positions.length);
  for (const index of head.indices) {
    assert.ok(Number.isInteger(index) && index >= 0 && index < vertexCount);
  }
  for (const value of head.positions) assert.ok(Number.isFinite(value));
  for (const value of head.colors) assert.ok(value >= 0 && value <= 1);
});

test('kafa: 24 blendshape hepsi etkili, deltalar sınırlı', () => {
  let allActive = true;
  for (const target of head.morphTargets) {
    assert.equal(target.deltas.length, head.positions.length, `${target.name}: uzunluk`);
    let max = 0;
    let moved = 0;
    for (let i = 0; i < target.deltas.length; i += 3) {
      const magnitude = Math.hypot(target.deltas[i], target.deltas[i + 1], target.deltas[i + 2]);
      if (magnitude > 1e-6) moved += 1;
      max = Math.max(max, magnitude);
      assert.ok(Number.isFinite(target.deltas[i]));
    }
    assert.ok(moved > 0, `${target.name}: hiç vertex etkilemiyor`);
    assert.ok(max <= 0.05, `${target.name}: ${max.toFixed(3)} m (bütçe 5 cm)`);
    allActive = allActive && moved > 0;
  }
  assert.equal(allActive, true);
});

test('kafa: ifadeler bölgesel — ağız hedefleri enseyi oynatmıyor', () => {
  const index = new Map(head.morphTargets.map((target) => [target.name, target]));
  const smile = index.get('mouthSmile').deltas;
  const jaw = index.get('jawOpen').deltas;
  let backMoved = 0;
  for (let v = 0; v < head.positions.length / 3; v += 1) {
    const z = head.positions[v * 3 + 2];
    if (z > -0.02) continue; // yalnız ense
    const smileMag = Math.hypot(smile[v * 3], smile[v * 3 + 1], smile[v * 3 + 2]);
    const jawMag = Math.hypot(jaw[v * 3], jaw[v * 3 + 1], jaw[v * 3 + 2]);
    if (smileMag > 1e-6 || jawMag > 1e-6) backMoved += 1;
  }
  assert.equal(backMoved, 0, `ensede ${backMoved} vertex hareket ediyor`);
});

test('kafa: deterministik ve ölçüye duyarlı', () => {
  const again = buildHeadGeometry({ skin: 'skin', hair: 'hair' });
  assert.deepEqual(again.positions.slice(0, 30), head.positions.slice(0, 30));
  const bigger = buildHeadGeometry({ width: 0.21, height: 0.27, depth: 0.23 });
  assert.ok(bigger.positions.some((value, i) => Math.abs(value - head.positions[i]) > 1e-4));
});

test('kafa: ten/dudak/kaş renkleri palette ile uyumlu', () => {
  const skin = PALETTE.skin;
  const skinRgb = [((skin >> 16) & 255) / 255, ((skin >> 8) & 255) / 255, (skin & 255) / 255];
  let skinMatches = 0;
  let lipPixels = 0;
  const lips = PALETTE.lips;
  const lipsRgb = [((lips >> 16) & 255) / 255, ((lips >> 8) & 255) / 255, (lips & 255) / 255];
  for (let i = 0; i < head.colors.length; i += 3) {
    const r = head.colors[i];
    const g = head.colors[i + 1];
    const b = head.colors[i + 2];
    if (Math.abs(r - skinRgb[0]) < 0.02 && Math.abs(g - skinRgb[1]) < 0.02) skinMatches += 1;
    if (r > lipsRgb[0] - 0.05 && g < lipsRgb[1] + 0.05 && g > lipsRgb[1] - 0.12 && b < lipsRgb[2] + 0.06) lipPixels += 1;
  }
  assert.ok(skinMatches > head.colors.length / 3 / 3, 'ten rengi baskın değil');
  assert.ok(lipPixels > 0, 'dudak rengi yok');
});

test('gövde: segment hiyerarşisi ve ölçüler', () => {
  const segments = buildBodySegments({ height: 1.8, girth: 1, colors: { shirt: 'uniform', trousers: 'black' } });
  const names = segments.map((segment) => segment.name);
  for (const required of ['pelvis', 'torso', 'head', 'armLeft', 'forearmLeft', 'armRight', 'forearmRight', 'thighLeft', 'shinLeft', 'footLeft', 'thighRight', 'shinRight', 'footRight']) {
    assert.ok(names.includes(required), `${required} segmenti yok`);
  }
  let tris = 0;
  for (const segment of segments) {
    assert.equal(segment.pivot.length, 3);
    if (!segment.parts.length) continue;
    const geometry = buildKitGeometry(segment.parts);
    assert.ok(geometry.triCount > 0, `${segment.name}: boş geometri`);
    tris += geometry.triCount;
  }
  assert.ok(tris < 9000, `gövde ${tris} üçgen (bütçe 9000)`);
  assert.ok(tris > 200, 'gövde çok basit');
  // Pivot yükseklikleri boy ile orantılı
  const torso = segments.find((segment) => segment.name === 'torso');
  assert.ok(Math.abs(torso.pivot[1] - 1.8 * 0.52) < 0.01);
});

test('ifade ağırlıkları: konuşma ve gülümseme 0..1 aralığında', () => {
  const idle = expressionWeights({});
  assert.equal(idle.jawOpen, 0);
  assert.equal(idle.mouthSmile, 0);
  const talk = expressionWeights({ talking: true, time: 0.12, smile: 0.6, brow: 0.4 });
  assert.ok(talk.jawOpen > 0 && talk.jawOpen <= 1);
  assert.ok(talk.mouthSmile > 0.5 && talk.mouthSmile <= 1);
  assert.ok(talk.browInnerUp > 0.3);
  const blink = expressionWeights({ blink: 1 });
  assert.ok(blink.eyeSquintLeft > 0.15);
  for (const value of Object.values(talk)) {
    assert.ok(value >= 0 && value <= 1, `ağırlık aralığı: ${value}`);
  }
  // Konuşurken çene zamanla değişir
  const samples = new Set();
  for (let t = 0; t < 1; t += 0.05) samples.add(expressionWeights({ talking: true, time: t }).jawOpen.toFixed(4));
  assert.ok(samples.size > 5, 'çene animasyonu sabit');
});

test('gövde: insan oranları, yere basan ayaklar, yumuşak hacimler', async () => {
  const { HAIR_STYLES } = await import('../../src/world/npc-geometry.js');
  const H = 1.78;
  const segments = buildBodySegments({ height: H, girth: 1, colors: {}, hairStyle: 'short' });
  const byName = new Map(segments.map((segment) => [segment.name, segment]));

  // İskelet oranları (metre cinsinden boy ile ölçekli)
  const near = (value, expected, tolerance = 0.01) => Math.abs(value - expected) <= tolerance;
  assert.ok(near(byName.get('pelvis').pivot[1], H * 0.52), 'kalça pivotu');
  assert.ok(near(byName.get('shinLeft').pivot[1], H * 0.285), 'diz pivotu');
  assert.ok(near(byName.get('footLeft').pivot[1], H * 0.055), 'ayak bileği pivotu');
  assert.ok(near(byName.get('head').pivot[1], H * 0.836), 'boyun üstü pivotu (çene hizası)');

  // Dünya uzayında dikey aralık: taban y = 0, tepe ≈ boy
  let minY = Infinity;
  let maxY = -Infinity;
  for (const segment of segments) {
    if (!segment.parts.length) continue;
    const { bbox } = buildKitGeometry(segment.parts);
    minY = Math.min(minY, bbox.min[1] + segment.pivot[1]);
    maxY = Math.max(maxY, bbox.max[1] + segment.pivot[1]);
  }
  assert.ok(Math.abs(minY) < 0.006, `ayaklar yerde değil: ${minY.toFixed(3)}`);
  assert.ok(maxY > H * 0.93 && maxY < H * 1.03, `tepe ${maxY.toFixed(3)} (boy ${H})`);

  // Yumuşak hacim: gövdede elipsoid/küre/koni ağırlıklı, kutu tek başına baskın değil
  const shapes = new Map();
  for (const segment of segments) {
    for (const part of segment.parts) shapes.set(part.shape, (shapes.get(part.shape) || 0) + 1);
  }
  assert.ok((shapes.get('ellipsoid') || 0) >= 4, 'elipsoid hacim yok');
  assert.ok((shapes.get('cyl') || 0) >= 4, 'konik uzuv yok');
  assert.ok((shapes.get('sphere') || 0) >= 3, 'küre eklem yok');
  const boxes = shapes.get('box') || 0;
  const total = [...shapes.values()].reduce((sum, n) => sum + n, 0);
  assert.ok(boxes / total < 0.45, `kutu oranı ${(boxes / total).toFixed(2)} (kutu görünümü)`);

  // Saç stilleri ayrışır, bilinmeyen stil 'short'a düşer
  const hairTris = new Map();
  for (const style of HAIR_STYLES) {
    const hair = buildBodySegments({ height: H, hairStyle: style }).find((segment) => segment.name === 'hair');
    assert.ok(hair.parts.length > 0, `${style}: saç yok`);
    hairTris.set(style, buildKitGeometry(hair.parts).triCount);
  }
  assert.equal(hairTris.size, new Set(HAIR_STYLES).size);
  assert.ok(new Set(hairTris.values()).size >= 3, `stilller aynı: ${[...hairTris.values()].join(',')}`);
  const fallback = buildBodySegments({ height: H, hairStyle: 'bilinmeyen' }).find((segment) => segment.name === 'hair');
  const shortHair = buildBodySegments({ height: H, hairStyle: 'short' }).find((segment) => segment.name === 'hair');
  assert.deepEqual(fallback.parts, shortHair.parts);

  // Deterministlik
  const again = buildBodySegments({ height: H, girth: 1, colors: {}, hairStyle: 'short' });
  assert.deepEqual(again.map((segment) => segment.pivot), segments.map((segment) => segment.pivot));
});

test('NPC tanımları: geçerli saç stili ve ten rengi taşır', async () => {
  const { HAIR_STYLES, NPC_COLORS } = await import('../../src/world/npc-geometry.js');
  const { NPC_DEFINITIONS } = await import('../../src/world/npc-spec.js');
  const styles = new Set();
  for (const definition of NPC_DEFINITIONS) {
    assert.ok(HAIR_STYLES.includes(definition.hairStyle), `${definition.id}: ${definition.hairStyle}`);
    styles.add(definition.hairStyle);
    assert.ok(definition.colors && typeof definition.colors.skin === 'string', `${definition.id}: ten rengi yok`);
    assert.ok(definition.height > 1.5 && definition.height < 2.0);
    for (const key of Object.keys(definition.colors)) {
      assert.ok(NPC_COLORS.includes(key) || ['apron', 'trousers'].includes(key), `${definition.id}: bilinmeyen renk ${key}`);
    }
  }
  assert.ok(styles.size >= 2, 'tüm NPC stilleri aynı');
});
