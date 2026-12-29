import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ANGLE,
  LEAF_THICKNESS,
  angleForRatio,
  leafBox,
  leafEnd,
  pointSegmentDistance,
  leafHitsCircle,
  insideSwingZone,
  swingSign,
  rotateDir
} from '../../src/interaction/door-geometry.js';

const hinge = { x: 0, z: 0 };
const dir = { x: 1, z: 0 };
const width = 0.9;

test('kapalı kanat duvar boyunca uzanır', () => {
  const end = leafEnd(hinge, dir, width, 0);
  assert.ok(Math.abs(end.bx - width) < 1e-9);
  assert.ok(Math.abs(end.bz) < 1e-9);
  const box = leafBox(hinge, dir, width, 0);
  assert.ok(Math.abs(box.maxX - (width + LEAF_THICKNESS / 2)) < 1e-9);
  assert.ok(Math.abs(box.maxZ - LEAF_THICKNESS / 2) < 1e-9);
});

test('açılma oranları 0/25/50/75/100 kademeli ve sınırlı', () => {
  assert.equal(angleForRatio(0), 0);
  assert.ok(Math.abs(angleForRatio(1) - MAX_ANGLE) < 1e-12);
  assert.ok(angleForRatio(2) === MAX_ANGLE, 'oran 1 ile sınırlanır');
  assert.ok(angleForRatio(-1) === 0);
  const ratios = [0, 0.25, 0.5, 0.75, 1];
  const angles = ratios.map(angleForRatio);
  for (let i = 1; i < angles.length; i += 1) assert.ok(angles[i] > angles[i - 1]);
  assert.ok(MAX_ANGLE < Math.PI * 0.56, 'kanat duvara fazla yaklaşmaz');
});

test('90° açılmış kanat kapı normali yönündedir', () => {
  const end = leafEnd(hinge, dir, width, Math.PI / 2);
  assert.ok(Math.abs(end.bx) < 1e-9);
  assert.ok(Math.abs(Math.abs(end.bz) - width) < 1e-9);
});

test('kanat kutusu her açıda iki ucu da kapsar', () => {
  for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
    const angle = angleForRatio(ratio);
    const end = leafEnd(hinge, dir, width, angle);
    const box = leafBox(hinge, dir, width, angle);
    for (const point of [{ x: end.ax, z: end.az }, { x: end.bx, z: end.bz }]) {
      assert.ok(point.x >= box.minX - 1e-9 && point.x <= box.maxX + 1e-9, `oran ${ratio} X`);
      assert.ok(point.z >= box.minZ - 1e-9 && point.z <= box.maxZ + 1e-9, `oran ${ratio} Z`);
    }
    const diagonal = Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ);
    assert.ok(diagonal >= width - 1e-6, `oran ${ratio} köşegen ${diagonal}`);
  }
});

test('kanat yayı içindeki oyuncuya değer, dışındakine değmez', () => {
  const inArc = { x: 0.7, z: 0.3 };
  let hits = 0;
  for (let degrees = 0; degrees <= 94; degrees += 2) {
    const angle = (degrees * Math.PI) / 180;
    if (leafHitsCircle(hinge, dir, width, angle, inArc, 0.28)) hits += 1;
    if (leafHitsCircle(hinge, dir, width, -angle, inArc, 0.28)) hits += 1;
  }
  assert.ok(hits > 10, `yay içinde çarpışma sayısı ${hits}`);

  const outsideArc = { x: -0.5, z: -0.4 };
  for (let degrees = 0; degrees <= 94; degrees += 2) {
    const angle = (degrees * Math.PI) / 180;
    assert.ok(!leafHitsCircle(hinge, dir, width, angle, outsideArc, 0.28));
    assert.ok(!leafHitsCircle(hinge, dir, width, -angle, outsideArc, 0.28));
  }
});

test('kapı yay bölgesi: normal yönünde evet, arkasında hayır', () => {
  const center = { x: 1.15, z: 5.5 };
  const normal = { x: 1, z: 0 };
  assert.ok(insideSwingZone(center, normal, 1.7, { x: 2.2, z: 5.5 }));
  assert.ok(!insideSwingZone(center, normal, 1.7, { x: -1.0, z: 5.5 }));
  assert.ok(!insideSwingZone(center, normal, 1.7, { x: 1.2, z: 20 }));
});

test('nokta-parça uzaklığı', () => {
  assert.equal(pointSegmentDistance(0, 2, 0, 0, 4, 0), 2);
  assert.equal(pointSegmentDistance(6, 0, 0, 0, 4, 0), 2);
});

test('kanat, normalin gösterdiği tarafa açılır (dört yön)', () => {
  const cases = [
    { dir: { x: 1, z: 0 }, normal: { x: 0, z: 1 } },
    { dir: { x: 1, z: 0 }, normal: { x: 0, z: -1 } },
    { dir: { x: 0, z: 1 }, normal: { x: 1, z: 0 } },
    { dir: { x: 0, z: 1 }, normal: { x: -1, z: 0 } },
    { dir: { x: -1, z: 0 }, normal: { x: 0, z: 1 } },
    { dir: { x: 0, z: -1 }, normal: { x: 1, z: 0 } }
  ];
  for (const { dir: d, normal } of cases) {
    const sign = swingSign(d, normal);
    assert.ok(sign === 1 || sign === -1);
    const opened = rotateDir(d, sign * MAX_ANGLE);
    const dot = opened.x * normal.x + opened.z * normal.z;
    assert.ok(dot > 0.9, `dir(${d.x},${d.z}) normal(${normal.x},${normal.z}) dot=${dot}`);
  }
});
