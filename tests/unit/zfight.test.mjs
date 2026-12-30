import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';

/**
 * Z-FIGHTING DENETİMİ ("zemin piksel piksel gel git yapıyor" hatası).
 *
 * GPU derinlik tamponu aynı düzlemde iki yüz gördüğünde hangi yüzün çizileceği
 * piksel piksel değişir. Kapalı kutularda bunun görünür hâli, **aynı yöne bakan
 * (ikisi de +Y ya da ikisi de −Y) ve alanı örtüşen** iki yatay yüzdür; ters yönlü
 * temas yüzleri arka yüz elemesiyle elenir.
 *
 * Bu test dünyayı üretir ve böyle bir çift kalmadığını doğrular. Yeni geometri
 * eklerken yatay yüzleri en az 1 mm kaydırın (bkz. `SURFACE_EPS`).
 */

const world = assembleWorld(buildPlan());

const EPS_Y = 1e-4; // aynı düzlem sayılma eşiği (0.1 mm)
const MIN_AREA = 0.02; // m² — bunun altındaki örtüşmeler göze batmaz

const FLOOR_LEVELS = [-3.2, 0, 3.2, 6.4];
const isFloorLevel = (y) => FLOOR_LEVELS.some((level) => Math.abs(y - level) < 0.03);

function horizontalFaces(part) {
  if (part.kind !== 'box' || part.rot) return [];
  const [x, y, z] = part.c;
  let [w, h, d] = part.s;
  // Yalnızca 90° katları döndürmeyi kesin hesaplıyoruz; ara açılı mobilya
  // parçalarında yatay yüz çakışması zaten beklenmiyor (AABB yanlış pozitif verirdi).
  const yaw = part.yaw || 0;
  const quarter = Math.round(yaw / (Math.PI / 2));
  if (Math.abs(yaw - quarter * (Math.PI / 2)) > 1e-6) return [];
  if (Math.abs(quarter) % 2 === 1) [w, d] = [d, w];
  const faces = [
    { y: y + h / 2, dir: 1, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 },
    { y: y - h / 2, dir: -1, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }
  ];
  // Zemin kotundaki alt yüzler zemin kaplamasının altında kalır: görünmezler.
  return faces.filter((face) => !(face.dir === -1 && isFloorLevel(face.y)));
}

function overlapArea(a, b) {
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  return ox > 0.001 && oz > 0.001 ? ox * oz : 0;
}

/** Aynı yöne bakan, aynı düzlemde örtüşen yatay yüz çiftleri. */
export function findCoplanarSurfaces(parts, { minArea = MIN_AREA, epsY = EPS_Y } = {}) {
  const faces = [];
  for (const part of parts) {
    for (const face of horizontalFaces(part)) {
      faces.push({ ...face, mat: part.mat, size: part.s });
    }
  }
  const conflicts = [];
  for (let i = 0; i < faces.length; i += 1) {
    for (let j = i + 1; j < faces.length; j += 1) {
      const a = faces[i];
      const b = faces[j];
      if (a.dir !== b.dir) continue;
      if (Math.abs(a.y - b.y) > epsY) continue;
      const area = overlapArea(a, b);
      if (area < minArea) continue;
      conflicts.push({
        y: a.y,
        dir: a.dir,
        area,
        a: { mat: a.mat, size: a.size },
        b: { mat: b.mat, size: b.size }
      });
    }
  }
  return conflicts.sort((left, right) => right.area - left.area);
}

test('dünyada aynı düzlemde örtüşen yatay yüz yok (z-fighting)', () => {
  const conflicts = findCoplanarSurfaces(world.parts);
  const summary = conflicts
    .slice(0, 8)
    .map(
      (c) =>
        `y=${c.y.toFixed(3)} ${c.dir > 0 ? 'üst' : 'alt'} ${c.a.mat}(${c.a.size.join('×')}) ↔ ${c.b.mat}(${c.b.size.join('×')}) ${c.area.toFixed(2)} m²`
    )
    .join('\n');
  assert.equal(conflicts.length, 0, `z-fighting çifti: ${conflicts.length}\n${summary}`);
});

test('dış zemin bina zemininin altında (çim/asfalt katmanları ayrı kotlarda)', () => {
  const grass = world.parts.filter((part) => part.mat === 'grass' && part.kind === 'box');
  assert.ok(grass.length > 0, 'çim yok');
  const groundFloorTop = 0;
  for (const part of grass) {
    const top = part.c[1] + part.s[1] / 2;
    assert.ok(top < groundFloorTop - 0.02, `çim üstü ${top} zemin katıyla çakışıyor`);
  }
  const roads = world.parts.filter((part) => part.mat === 'asphalt' && part.kind === 'box');
  const tops = roads.map((part) => Number((part.c[1] + part.s[1] / 2).toFixed(3)));
  assert.equal(new Set(tops).size, tops.length, `asfalt üst kotları tekrar ediyor: ${tops.join(', ')}`);
});

test('kat yüksekliğindeki duvarlar zemin kaplaması düzleminde bitmez', () => {
  // Duvarların üst yüzü üst katın zemin kaplamasıyla (kalınlık 0.02) çakışmasın.
  const walls = world.parts.filter(
    (part) =>
      part.kind === 'box' &&
      ['wall', 'wallAccent', 'wallAccentWarm', 'facade'].includes(part.mat) &&
      part.s[1] > 1.5 &&
      !part.rot
  );
  assert.ok(walls.length > 100, `duvar parçası ${walls.length}`);
  for (const wall of walls) {
    const top = wall.c[1] + wall.s[1] / 2;
    for (const level of FLOOR_LEVELS) {
      assert.ok(
        Math.abs(top - level) > 0.01,
        `duvar üstü tam zemin kotunda (${top.toFixed(3)}) — zemin kaplamasıyla çakışır`
      );
    }
  }
});

test('merdiven basamakları renkli: ahşap kaplama, rıht ve metal burun', () => {
  const steps = world.parts.filter((part) => part.mat === 'stairTread');
  const risers = world.parts.filter((part) => part.mat === 'stairRiser');
  const noses = world.parts.filter((part) => part.mat === 'metal' && part.kind === 'box' && part.s[1] <= 0.02);
  assert.ok(steps.length >= 48, `basamak kaplaması ${steps.length}`);
  assert.ok(risers.length >= 48, `rıht kaplaması ${risers.length}`);
  assert.ok(noses.length >= 48, `kaymaz burun ${noses.length}`);
  // Her basamak gövdesi (stone) hâlâ var ama kaplama ondan daha yüksek.
  const stoneSteps = world.parts.filter((part) => part.mat === 'stone' && part.s[1] > 0.05);
  assert.ok(stoneSteps.length > 0, 'basamak taşıyıcısı yok');
});

test('materyal kayıtları merdiven malzemelerini içerir', async () => {
  const { MATERIAL_KEYS } = await import('../../src/render/material-keys.js');
  const { PALETTE } = await import('../../src/render/palette.js');
  for (const key of ['stairTread', 'stairRiser']) {
    assert.ok(MATERIAL_KEYS.includes(key), `${key} anahtarı yok`);
    assert.ok(Number.isInteger(PALETTE[key]), `${key} paleti yok`);
  }
  // Palet ile malzeme rengi aynı olmalı (tek kaynak kuralı).
  const source = await import('node:fs').then((fs) => fs.readFileSync('src/render/materials.js', 'utf8'));
  assert.match(source, /stairTread: toledo\(0xa4713f/);
  assert.match(source, /stairRiser: toledo\(0xc9c1b0/);
});

test('merdiven detayı: rıht ön yüzde, gövde içeride, burun basılan kenarda', () => {
  const plan = buildPlan();
  const stairs = plan.stairs;
  const treads = world.parts.filter((part) => part.mat === 'stairTread' && part.kind === 'box');
  const risers = world.parts.filter((part) => part.mat === 'stairRiser' && part.kind === 'box');
  const noses = world.parts.filter((part) => part.mat === 'metal' && part.kind === 'box' && part.s[1] <= 0.012);
  const bodies = world.parts.filter((part) => part.mat === 'stone' && part.kind === 'box' && part.s[1] > 0.05);

  assert.equal(treads.length, 48 + stairs.length, 'her basamak + her sahanlık kaplaması');
  assert.equal(risers.length, 48);

  for (const stair of stairs) {
    for (const step of stair.steps) {
      const east = step.flight === 'east';
      const faceZ = east ? step.rect.maxZ : step.rect.minZ;
      const inward = east ? -1 : 1; // basamağın içeri (yükselen) yönü
      const cx = (step.rect.minX + step.rect.maxX) / 2;
      const cz = (step.rect.minZ + step.rect.maxZ) / 2;

      const riser = risers.find(
        (part) =>
          Math.abs(part.c[0] - cx) < 0.02 &&
          Math.abs(part.c[2] - (faceZ + inward * 0.007)) < 0.02 &&
          Math.abs(part.c[1] - step.topY) < 0.3
      );
      assert.ok(riser, `rıht yok: ${stair.id}/${step.flight}/${step.index}`);
      // Rıht, basamak üst kotunun hemen altında biter (tread kalınlığı kadar).
      const riserTop = riser.c[1] + riser.s[1] / 2;
      assert.ok(Math.abs(riserTop - (step.topY - 0.045)) < 0.01, `rıht üstü ${riserTop} ≠ ${step.topY - 0.045}`);

      const body = bodies.find(
        (part) =>
          Math.abs(part.c[0] - cx) < 0.02 &&
          Math.abs(part.c[2] - cz) < 0.2 &&
          Math.abs(part.c[1] + part.s[1] / 2 - (step.topY - 0.045)) < 0.02
      );
      assert.ok(body, `gövde yok: ${step.flight}/${step.index}`);
      const bodyFace = body.c[2] + (inward < 0 ? body.s[2] / 2 : -body.s[2] / 2);
      assert.ok(
        Math.abs(bodyFace - (faceZ + inward * 0.014)) < 0.01,
        `gövde ön yüzü ${bodyFace.toFixed(3)} rıhtın arkasında değil`
      );

      const nose = noses.find(
        (part) =>
          Math.abs(part.c[0] - cx) < 0.02 &&
          Math.abs(part.c[2] - (faceZ + inward * 0.025)) < 0.02 &&
          Math.abs(part.c[1] - step.topY) < 0.2
      );
      assert.ok(nose, `burun yanlış kenarda: ${step.flight}/${step.index}`);
      assert.ok(nose.c[1] + nose.s[1] / 2 > step.topY - 0.001, 'burun kaplamanın üstüne çıkmıyor');
    }
  }
});
