import test from 'node:test';
import assert from 'node:assert/strict';

import {
  solveTwoBone,
  forwardLeg,
  gaitFoot,
  solveFabrik,
  distributeLookAt,
  lookAngles,
  groundHipOffset,
  IK_LIMITS
} from '../../src/world/ik.js';

/**
 * ALAN — TERS KİNEMATİK (r15)
 *
 * Kullanıcı isteği: "İnverse kinematics uygula." Bu testler çözücünün
 * **matematiksel doğruluğunu** kilitler: ulaşılan hedef, korunan kemik
 * uzunlukları, eklem yönü (diz öne / dirsek arkaya), erişilemez hedefte
 * gergin kalma, yürüyüş fazında ayak kaymaması, bakış paylaşımı ve FABRIK
 * zincirinin yakınsaması.
 */

const UPPER = 0.4183;
const LOWER = 0.4094;
const HIP = { y: 0.9256, z: 0 };

const distance = (a, b) => Math.hypot(a.y - b.y, a.z - b.z);

test('IK: iki kemikli çözücü hedefe tam ulaşır (kosinüs teoremi)', () => {
  // Ulaşılabilir hedefler (u+l = 0.8277; tam gergin sınırın içinde kalınmalı).
  const targets = [
    { y: 0.12, z: 0 },
    { y: 0.14, z: 0.15 },
    { y: 0.14, z: -0.18 },
    { y: 0.35, z: 0.1 }
  ];
  for (const target of targets) {
    const solved = solveTwoBone({ root: HIP, target, upper: UPPER, lower: LOWER, bendSign: -1 });
    assert.equal(solved.reached, true, `${target.z}: hedef erişilebilir olmalı`);
    assert.ok(distance(solved.end, target) < 1e-6, `${target.z}: uç hedefte değil (${distance(solved.end, target)})`);
    // İleri kinematik ters fonksiyonla aynı sonucu vermeli.
    const fk = forwardLeg({ root: HIP, upper: UPPER, lower: LOWER, thigh: solved.thigh, shin: solved.shin });
    assert.ok(distance(fk, solved.end) < 1e-9, 'ileri/geri kinematik tutarsız');
  }
});

test('IK: kemik uzunlukları korunur ve diz ÖNE kırılır', () => {
  const target = { y: 0.14, z: 0.12 };
  const solved = solveTwoBone({ root: HIP, target, upper: UPPER, lower: LOWER, bendSign: -1 });
  const knee = { y: HIP.y - UPPER * Math.cos(solved.thigh), z: HIP.z - UPPER * Math.sin(solved.thigh) };
  assert.ok(Math.abs(distance(HIP, knee) - UPPER) < 1e-9, 'uyluk uzunluğu değişti');
  assert.ok(Math.abs(distance(knee, solved.end) - LOWER) < 1e-9, 'baldır uzunluğu değişti');
  assert.ok(knee.z > 0.02, `diz öne kırılmıyor (z=${knee.z.toFixed(3)})`);
  // Diz asla gerginlik sınırını aşacak kadar bükülmez (iç açı > 0).
  assert.ok(solved.shin > 0 && solved.shin <= Math.PI, `baldır açısı ${solved.shin}`);
  // Dirsek (bendSign +1) ters yönde kırılır.
  const arm = solveTwoBone({ root: { y: 1.45, z: 0 }, target: { y: 1.25, z: 0.1 }, upper: 0.33, lower: 0.28, bendSign: 1 });
  const elbow = { y: 1.45 - 0.33 * Math.cos(arm.thigh), z: -0.33 * Math.sin(arm.thigh) };
  assert.ok(elbow.z < 0, 'dirsek arkaya kırılmıyor');
});

test('IK: erişilemeyen hedefte kemik gergin kalır, NaN üretmez', () => {
  const far = solveTwoBone({ root: HIP, target: { y: -0.6, z: 0.9 }, upper: UPPER, lower: LOWER, bendSign: -1 });
  assert.equal(far.reached, false);
  assert.ok(distance(HIP, far.end) <= UPPER + LOWER + 1e-6, 'kemik toplamından uzun');
  assert.ok(distance(HIP, far.end) > UPPER + LOWER - 0.01, 'gergin değil');
  assert.equal(far.shin, 0, 'gergin bacakta diz bükülmemeli');
  for (const value of [far.thigh, far.shin, far.end.y, far.end.z]) assert.ok(Number.isFinite(value));

  // Hedef kökün tam üstünde (tanımsız yön) ve sıfır uzunlukta kemik: NaN yok.
  const degenerate = solveTwoBone({ root: HIP, target: { y: HIP.y, z: HIP.z }, upper: UPPER, lower: LOWER });
  assert.ok(Number.isFinite(degenerate.thigh) && Number.isFinite(degenerate.end.y));
});

test('IK: yürüyüş fazında ayak yere basar, salınımda kalkar, kaymaz', () => {
  const stride = 0.42;
  const lift = 0.11;
  const ankleY = 0.0979;
  let previousZ = null;
  let plantedFrames = 0;
  let liftedFrames = 0;
  let maxLift = 0;
  const velocity = [];
  for (let i = 0; i < 120; i += 1) {
    const phase = (i / 120) * Math.PI * 2;
    const foot = gaitFoot({ phase, stride, lift, ankleHeight: ankleY });
    assert.ok(Number.isFinite(foot.y) && Number.isFinite(foot.z));
    assert.ok(Math.abs(foot.z) <= stride / 2 + 1e-9, `adım ${foot.z} sınırı aşıyor`);
    assert.ok(foot.y >= ankleY - 1e-9, 'ayak yere gömülüyor');
    if (foot.planted) {
      plantedFrames += 1;
      assert.ok(Math.abs(foot.y - ankleY) < 1e-9, 'basış fazında ayak havada');
      if (previousZ !== null) velocity.push(Math.abs(foot.z - previousZ));
    } else {
      liftedFrames += 1;
      maxLift = Math.max(maxLift, foot.y - ankleY);
      // Faz sınırında (kalkış/iniş) ayak henüz yerden ayrılmamış olabilir.
      const phaseInSwing = ((phase % (Math.PI * 2)) - Math.PI) / Math.PI;
      if (phaseInSwing > 0.15 && phaseInSwing < 0.85) {
        assert.ok(foot.y > ankleY + 0.01, `salınım ortasında ayak kalkmıyor (${(foot.y - ankleY).toFixed(3)})`);
      }
    }
    previousZ = foot.z;
  }
  assert.ok(plantedFrames > 40 && liftedFrames > 40, `faz dağılımı ${plantedFrames}/${liftedFrames}`);
  assert.ok(Math.abs(maxLift - lift) < 0.02, `en büyük ayak kalkışı ${maxLift.toFixed(3)} (beklenen ${lift})`);
  // Basış fazında adım **sabit hızlıdır** → yerle temas sırasında kayma yok.
  const mean = velocity.reduce((sum, value) => sum + value, 0) / velocity.length;
  for (const value of velocity) {
    assert.ok(Math.abs(value - mean) < mean * 0.12, `basış hızı değişken (${value.toFixed(4)} vs ${mean.toFixed(4)})`);
  }
  // Salınım öne döner: faz π'de ayak en geride, 2π'de en önde.
  const back = gaitFoot({ phase: Math.PI * 1.001, stride, lift, ankleHeight: ankleY });
  const front = gaitFoot({ phase: Math.PI * 1.999, stride, lift, ankleHeight: ankleY });
  assert.ok(front.z > back.z + 0.2, 'salınım ayağı öne taşımıyor');
});

test('IK: kök yüksekliği basan ayağı yere oturtur', () => {
  // Bacak hedefe yetişemediğinde pozitif offset (kök alçaltma) döner.
  const short = groundHipOffset({ hipY: 0.82, legs: [{ upper: 0.3, lower: 0.3, target: { y: 0.1, z: 0.4 } }] });
  assert.ok(short < -0.2, `kök alçalmıyor (${short.toFixed(3)})`);
  // Ulaşılabilir hedefte düzeltme gerekmez.
  const reachable = groundHipOffset({ hipY: 0.82, legs: [{ upper: 0.42, lower: 0.41, target: { y: 0.1, z: 0.05 } }] });
  assert.equal(reachable, 0, 'gereksiz düzeltme');
  // İki bacaktan kısıtlayıcı olanı belirler.
  const both = groundHipOffset({
    hipY: 0.82,
    legs: [
      { upper: 0.42, lower: 0.41, target: { y: 0.1, z: 0.05 } },
      { upper: 0.42, lower: 0.41, target: { y: 0.1, z: 0.55 } }
    ]
  });
  assert.ok(both < 0, 'kısıtlayıcı bacak göz ardı edildi');
});

test('FABRIK: zincir hedefe yakınsar ve kemik uzunluklarını korur', () => {
  const chain = [
    [0, 0, 0],
    [0, 0.3, 0],
    [0, 0.6, 0],
    [0, 0.9, 0]
  ];
  const target = [0.35, 0.75, 0.1];
  const result = solveFabrik(chain, target, { iterations: 24, tolerance: 1e-5 });
  assert.ok(result.error < 0.01, `hata ${result.error}`);
  assert.ok(result.iterations > 0);
  // Uzunluklar korunur.
  for (let i = 0; i < chain.length - 1; i += 1) {
    const before = Math.hypot(chain[i + 1][0] - chain[i][0], chain[i + 1][1] - chain[i][1], chain[i + 1][2] - chain[i][2]);
    const after = Math.hypot(
      result.points[i + 1][0] - result.points[i][0],
      result.points[i + 1][1] - result.points[i][1],
      result.points[i + 1][2] - result.points[i][2]
    );
    assert.ok(Math.abs(before - after) < 1e-6, `${i}: uzunluk ${before} → ${after}`);
  }
  assert.deepEqual(result.points[0], [0, 0, 0], 'kök kaydı');
  // Erişilemeyen hedef: zincir tamamen gergin, hata = fazlalık.
  const stretched = solveFabrik(chain, [0, 2, 0], { iterations: 8 });
  assert.ok(stretched.error > 1, 'gerginlik hatası raporlanmadı');
  const last = stretched.points[stretched.points.length - 1];
  assert.ok(Math.abs(last[1] - 0.9) < 1e-6, 'gergin zincir uzamadı');
});

test('bakış: boyun + kafa arasında sınırlı paylaşım', () => {
  const zero = distributeLookAt({ yaw: 0, pitch: 0 });
  assert.equal(zero.head.yaw, 0);
  assert.equal(zero.neck.yaw, 0);

  const side = distributeLookAt({ yaw: (45 * Math.PI) / 180, pitch: (10 * Math.PI) / 180 });
  assert.ok(Math.abs(side.head.yaw + side.neck.yaw - (45 * Math.PI) / 180) < 1e-9, 'toplam yaw korunmadı');
  assert.ok(Math.abs(side.neck.yaw) <= (25 * Math.PI) / 180 + 1e-9, 'boyun sınırı aşıldı');
  assert.ok(Math.abs(side.head.yaw) <= (70 * Math.PI) / 180 + 1e-9, 'kafa sınırı aşıldı');

  // Çok büyük açı: kafa sınırda kalır, kalan pay raporlanır.
  const behind = distributeLookAt({ yaw: Math.PI, pitch: 1.2 });
  assert.ok(Math.abs(behind.head.yaw) <= (70 * Math.PI) / 180 + 1e-9);
  assert.ok(Math.abs(behind.head.pitch) <= IK_LIMITS.headPitch + 1e-9);
  assert.ok(Math.abs(behind.remaining.yaw) > 0.5, 'kalan pay raporlanmadı');
});

test('bakış açıları: ön/yan/yukarı doğru hesaplanır', () => {
  const from = { x: 0, y: 1.6, z: 0 };
  assert.ok(Math.abs(lookAngles(from, { x: 0, y: 1.6, z: 5 }).yaw) < 1e-9);
  assert.ok(Math.abs(lookAngles(from, { x: 5, y: 1.6, z: 0 }).yaw - Math.PI / 2) < 1e-9);
  assert.ok(lookAngles(from, { x: 0, y: 0.6, z: 2 }).pitch > 0.3, 'aşağı bakış işareti');
  assert.ok(lookAngles(from, { x: 0, y: 2.6, z: 2 }).pitch < -0.3, 'yukarı bakış işareti');
});

test('IK: basış fazı sabit hızlıdır — bir fazı tam olarak bir adım yolu kaplar (kayma yok)', () => {
  // Kaymanın olmaması iki şeye bağlı: (1) basışta z(phase) doğrusal, yani ayak
  // gövdeye göre sabit hızla geriye kayar; (2) faz, kat edilen MESAFEYE bağlı
  // ilerler (npc-render). Burada (1) doğrulanıyor.
  const stride = IK_LIMITS.stride;
  const ankle = 0.1;
  const steps = 32;
  let prev = null;
  let deltas = [];
  for (let i = 0; i <= steps; i += 1) {
    const phase = (i / steps) * Math.PI * (1 - 1e-9);
    const foot = gaitFoot({ phase, stride, ankleHeight: ankle });
    assert.equal(foot.planted, true);
    assert.ok(Math.abs(foot.y - ankle) < 1e-12, 'basışta ayak yerde kalmalı');
    if (prev !== null) deltas.push(foot.z - prev);
    prev = foot.z;
  }
  const perStep = stride / steps;
  for (const delta of deltas) {
    assert.ok(Math.abs(delta + perStep) < 1e-9, `basış hızı sabit değil: ${delta}`);
  }
  // Yarım turda tam olarak `stride` kadar yol: z(+stride/2) → z(−stride/2).
  assert.ok(Math.abs(gaitFoot({ phase: 0, stride }).z - stride / 2) < 1e-12);
  assert.ok(Math.abs(gaitFoot({ phase: Math.PI * (1 - 1e-9), stride }).z + stride / 2) < 1e-6);
});

test('IK: salınım yayı temas anında yumuşak kapanır (ayak sıçramaz)', () => {
  // sin² zarfı: kalkış ve inişte dikey hız sıfır → 60 Hz'de bile temas karesinde
  // ayak görünür biçimde düşmez.
  const ankle = 0.1;
  const lift = IK_LIMITS.lift;
  const near = gaitFoot({ phase: Math.PI * 2 - 0.02, lift, ankleHeight: ankle });
  assert.ok(Math.abs(near.y - ankle) < 1e-3, `temas öncesi yükseklik ${near.y.toFixed(4)}`);
  assert.equal(near.planted, false);
  const takeoff = gaitFoot({ phase: Math.PI + 0.02, lift, ankleHeight: ankle });
  assert.ok(Math.abs(takeoff.y - ankle) < 1e-3, `kalkış sonrası yükseklik ${takeoff.y.toFixed(4)}`);
  // Tepe noktası tam `lift`.
  assert.ok(Math.abs(gaitFoot({ phase: Math.PI * 1.5, lift, ankleHeight: ankle }).y - (ankle + lift)) < 1e-12);
});

test('IK: dönüş açısal hızı sınırlı (gövde tek karede sıçramaz)', () => {
  assert.ok(IK_LIMITS.turnRate > 0 && IK_LIMITS.turnRate <= Math.PI + 1e-9);
  // π rad/s = 180°/s → 60 Hz'de kare başına en fazla 3°, 20 Hz'de 9°.
  const perFrame60 = (IK_LIMITS.turnRate / 60) * (180 / Math.PI);
  assert.ok(perFrame60 < 3.01, `kare başına dönüş ${perFrame60.toFixed(2)}°`);
});
