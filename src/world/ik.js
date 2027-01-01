/**
 * TERS KİNEMATİK (IK) — iki kemikli analitik çözücü + FABRIK zinciri + bakış dağıtımı.
 *
 * Neden var (r15): r14'e kadar NPC uzuvları **ileri kinematik** ile sürülüyordu —
 * uyluk/baldır açıları elle ayarlanmış sinüs eğrileriydi. Sonuç: ayak yere
 * "basıyor" gibi görünse de basış anında kayıyor, gövde yüksekliği ayrı bir
 * yama (root drop) ile düzeltiliyordu ve hiçbir uzuv bir **hedefe** ulaşmıyordu.
 *
 * Bu modül gerçek çözücüleri verir:
 *   • `solveTwoBone` — bacağın/kolu iki kemikle (uyluk+baldır, üst kol+ön kol)
 *     verilen hedefe ulaştırır (kosinüs teoremi, vektör düzleminde, dirsek/diz
 *     yönü kutup vektörüyle belirlenir). Hedef erişilemezse kemik **gergin**
 *     kalır ve `reached:false` döner.
 *   • `forwardLeg` / `forwardArm` — aynı açılardan uç noktayı hesaplar (test ve
 *     kök yüksekliği düzeltmesi için ters fonksiyon).
 *   • `solveFabrik` — çok kemikli zincir (omurga eğilmesi, boyun+kafa) için
 *     klasik FABRIK; kemik uzunlukları korunur.
 *   • `distributeLookAt` — hedefe bakışı boyun/kafa arasında **açı sınırlarıyla**
 *     paylaştırır (kafa 70°, boyun 25° döner; gerisi gövdeye kalır).
 *   • `gaitFoot` — yürüyüş döngüsünden ayak hedefi üretir: basış fazında ayak
 *     sabit hızla geriye kayar (yerde kayma yok), salınım fazında yay çizer.
 *
 * Hepsi saf matematik: Three.js ve Node API'si yok. Açı birimi radyan, uzunluk
 * metre. Bacak/kolda düzlem YZ (karakter yerel uzayı; +z ileri).
 */

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const TAU = Math.PI * 2;

/**
 * İki kemikli zincir (düzlem YZ): kökten hedefe.
 *
 * Kemik yönü `rotation.x = a` ile verilir: d(a) = (0, −cos a, −sin a).
 * Diz/dirsek `bendSign` yönünde kırılır (+1 → eklem +z'ye doğru çıkar).
 *
 * @param {{y: number, z: number}} root kök (kalça/omuz) konumu
 * @param {{y: number, z: number}} target uç hedefi (ayak bileği/el)
 * @param {number} upper üst kemik uzunluğu (m)
 * @param {number} lower alt kemik uzunluğu (m)
 * @param {number} [bendSign] eklem yönü (+1 eklem öne)
 * @returns {{thigh: number, shin: number, end: {y: number, z: number}, reached: boolean, distance: number}}
 */
export function solveTwoBone({ root, target, upper, lower, bendSign = 1 }) {
  const dy = target.y - root.y;
  const dz = target.z - root.z;
  const distance = Math.hypot(dy, dz);
  const minReach = Math.abs(upper - lower) + 1e-4;
  const maxReach = upper + lower - 1e-4;

  // Hedef erişim dışındaysa kemik gergin kalır (yön korunur, uzunluk kısılır).
  const reached = distance <= maxReach && distance >= minReach;
  const clampedDistance = clamp(distance, minReach, maxReach);
  if (distance < 1e-6) {
    // Hedef kökün tam üstünde: tanımsız yön → düz aşağı kabul et.
    return {
      thigh: 0,
      shin: 0,
      end: { y: root.y - clampedDistance * Math.cos(0), z: root.z },
      reached,
      distance
    };
  }

  // Doğrudan hedefe bakan kemik açısı: d(a) hedef yönüne eşitlenir.
  const aim = Math.atan2(-dz / distance, -dy / distance);
  // Kosinüs teoremi: üst kemik, hedef doğrusundan α kadar sapar.
  const cosAlpha = clamp((upper * upper + clampedDistance * clampedDistance - lower * lower) / (2 * upper * clampedDistance), -1, 1);
  const alpha = Math.acos(cosAlpha);
  // Diz iç açısı → alt kemik, üst kemiğe göre β kadar kırılır.
  const cosKnee = clamp((upper * upper + lower * lower - clampedDistance * clampedDistance) / (2 * upper * lower), -1, 1);
  const beta = Math.PI - Math.acos(cosKnee);

  // Erişilemeyen (çok uzak) hedefte uzuv **tam gergin** kalır: diz/dirsek bükülmez
  // ve uç, hedef yönünde maksimum erişim noktasına düşer. (Çok yakın hedefte
  // ise eklem fiziksel sınırına kadar bükülür — aşağıdaki kosinüs teoremi.)
  const straight = distance > maxReach;
  const thigh = straight ? aim : aim + bendSign * alpha;
  const shin = straight ? 0 : -bendSign * beta;

  return {
    thigh,
    shin,
    end: forwardLeg({ root, upper, lower, thigh, shin }),
    reached,
    distance
  };
}

/**
 * İleri kinematik: `solveTwoBone` açılarından uç noktası.
 * (Aynı zamanda testte çözücünün tersi olarak kullanılır.)
 */
export function forwardLeg({ root, upper, lower, thigh, shin }) {
  const upperAngle = thigh;
  const lowerAngle = thigh + shin;
  return {
    y: root.y - upper * Math.cos(upperAngle) - lower * Math.cos(lowerAngle),
    z: root.z - upper * Math.sin(upperAngle) - lower * Math.sin(lowerAngle)
  };
}

/**
 * Yürüyüş döngüsünden **ayak hedefi** (karakter yerel uzayı).
 *
 * `phase` 0…2π arasında döner. Basış (stance) fazında ayak yerde kalır ve
 * gövdeye göre **sabit hızla geriye** kayar; salınım (swing) fazında yay çizerek
 * öne döner. Böylece ayak yere sürtünmeden basar (eski sinüs sürümünde ayak
 * basış anında da hareket ediyordu).
 *
 * @param {{phase: number, stride?: number, lift?: number, ankleHeight?: number, direction?: number}} options
 * @returns {{y: number, z: number, planted: boolean, weight: number}}
 */
export function gaitFoot({ phase, stride = 0.42, lift = 0.11, ankleHeight = 0.055, direction = 1 }) {
  const p = ((phase % TAU) + TAU) % TAU;
  const half = Math.PI;
  const swingStart = half; // 0…π basış, π…2π salınım
  if (p < swingStart) {
    // Basış: +stride/2 → −stride/2 doğrusal (sabit hız = kayma yok).
    const t = p / swingStart;
    return {
      y: ankleHeight,
      z: direction * stride * (0.5 - t),
      planted: true,
      weight: Math.sin(Math.PI * t) // destek ağırlığı (gövde bu bacağa yaslanır)
    };
  }
  // Salınım: yay (yükselme + öne dönüş). Yükseklik zarfı sin² ile kapanır:
  // kalkış ve inişte dikey hız sıfır olur → temas anında ayak sıçramaz
  // (sin(πt) zarfı 60 Hz'de bile son karede 1 cm'lik düşüş bırakıyordu).
  const t = (p - swingStart) / half;
  const eased = t * t * (3 - 2 * t);
  const arc = Math.sin(Math.PI * t);
  return {
    y: ankleHeight + lift * arc * arc,
    z: direction * stride * (-0.5 + eased),
    planted: false,
    weight: 0
  };
}

/**
 * Kök (kalça) yüksekliği düzeltmesi: verilen ayak hedeflerine **her bacak
 * yetişecek** şekilde kalçanın en fazla ne kadar alçalması gerektiğini verir.
 *
 * Bacak düzlemde çalışır: kalça (h, 0), hedef (ty, tz) → erişim şartı
 *   hypot(h − ty, tz) ≤ upper + lower  ⇒  h ≤ ty + √((u+l)² − tz²).
 * En kısıtlayıcı bacak belirler; sonuç **yalnız alçaltır** (pozitif çıkmaz).
 *
 * @param {{hipY: number, legs: Array<{upper: number, lower: number, target: {y: number, z: number}}>}} options
 * @returns {number} köke eklenecek dikey kaydırma (≤ 0)
 */
export function groundHipOffset({ hipY, legs }) {
  let limit = Infinity;
  for (const leg of legs) {
    const reach = leg.upper + leg.lower - 1e-3;
    const lateral = Math.abs(leg.target.z);
    const allowed = leg.target.y + Math.sqrt(Math.max(0, reach * reach - lateral * lateral));
    limit = Math.min(limit, allowed);
  }
  if (!Number.isFinite(limit)) return 0;
  return Math.min(0, limit - hipY);
}

/**
 * FABRIK — çok kemikli zincir çözücü (3B). Kemik uzunlukları korunur.
 *
 * @param {Array<[number, number, number]>} points zincir noktaları (kök → uç)
 * @param {[number, number, number]} target hedef
 * @param {{iterations?: number, tolerance?: number}} [options]
 * @returns {{points: Array<[number, number, number]>, error: number, iterations: number}}
 */
export function solveFabrik(points, target, { iterations = 10, tolerance = 1e-4 } = {}) {
  const count = points.length;
  if (count < 2) return { points: points.map((p) => [...p]), error: 0, iterations: 0 };
  const lengths = [];
  for (let i = 0; i < count - 1; i += 1) {
    lengths.push(Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1], points[i + 1][2] - points[i][2]));
  }
  const total = lengths.reduce((sum, value) => sum + value, 0);
  const root = [...points[0]];
  const chain = points.map((p) => [...p]);
  const distance = Math.hypot(target[0] - root[0], target[1] - root[1], target[2] - root[2]);
  if (distance > total) {
    // Erişilemez: tamamen hedefe doğru geril.
    for (let i = 1; i < count; i += 1) {
      const dir = [
        (target[0] - chain[i - 1][0]) / (Math.hypot(target[0] - chain[i - 1][0], target[1] - chain[i - 1][1], target[2] - chain[i - 1][2]) || 1),
        (target[1] - chain[i - 1][1]) / (Math.hypot(target[0] - chain[i - 1][0], target[1] - chain[i - 1][1], target[2] - chain[i - 1][2]) || 1),
        (target[2] - chain[i - 1][2]) / (Math.hypot(target[0] - chain[i - 1][0], target[1] - chain[i - 1][1], target[2] - chain[i - 1][2]) || 1)
      ];
      chain[i] = [
        chain[i - 1][0] + dir[0] * lengths[i - 1],
        chain[i - 1][1] + dir[1] * lengths[i - 1],
        chain[i - 1][2] + dir[2] * lengths[i - 1]
      ];
    }
    return { points: chain, error: distance - total, iterations: 0 };
  }

  let error = Math.hypot(chain[count - 1][0] - target[0], chain[count - 1][1] - target[1], chain[count - 1][2] - target[2]);
  let used = 0;
  for (let iteration = 0; iteration < iterations && error > tolerance; iteration += 1) {
    used = iteration + 1;
    // İleri: uç hedefe çekilir.
    chain[count - 1] = [...target];
    for (let i = count - 2; i >= 0; i -= 1) {
      const dx = chain[i][0] - chain[i + 1][0];
      const dy = chain[i][1] - chain[i + 1][1];
      const dz = chain[i][2] - chain[i + 1][2];
      const length = Math.hypot(dx, dy, dz) || 1;
      const r = lengths[i] / length;
      chain[i] = [chain[i + 1][0] + dx * r, chain[i + 1][1] + dy * r, chain[i + 1][2] + dz * r];
    }
    // Geri: kök sabitlenir.
    chain[0] = [...root];
    for (let i = 0; i < count - 1; i += 1) {
      const dx = chain[i + 1][0] - chain[i][0];
      const dy = chain[i + 1][1] - chain[i][1];
      const dz = chain[i + 1][2] - chain[i][2];
      const length = Math.hypot(dx, dy, dz) || 1;
      const r = lengths[i] / length;
      chain[i + 1] = [chain[i][0] + dx * r, chain[i][1] + dy * r, chain[i][2] + dz * r];
    }
    error = Math.hypot(chain[count - 1][0] - target[0], chain[count - 1][1] - target[1], chain[count - 1][2] - target[2]);
  }
  return { points: chain, error, iterations: used };
}

/**
 * Bakışı boyun + kafa arasında paylaştırır (açı sınırlı).
 *
 * @param {{yaw: number, pitch: number}} desired istenen bakış (radyan)
 * @param {{headYaw?: number, headPitch?: number, neckYaw?: number, neckPitch?: number}} [limits]
 * @returns {{neck: {yaw: number, pitch: number}, head: {yaw: number, pitch: number}, remaining: {yaw: number, pitch: number}}}
 */
export function distributeLookAt(desired, limits = {}) {
  const headYawLimit = limits.headYaw ?? (70 * Math.PI) / 180;
  const headPitchLimit = limits.headPitch ?? (28 * Math.PI) / 180;
  const neckYawLimit = limits.neckYaw ?? (25 * Math.PI) / 180;
  const neckPitchLimit = limits.neckPitch ?? (12 * Math.PI) / 180;

  // Boyun önce pay alır (kafa sınırına yaklaşınca boyun devreye girer).
  const neckYaw = clamp(desired.yaw * 0.35, -neckYawLimit, neckYawLimit);
  const neckPitch = clamp(desired.pitch * 0.3, -neckPitchLimit, neckPitchLimit);
  const headYaw = clamp(desired.yaw - neckYaw, -headYawLimit, headYawLimit);
  const headPitch = clamp(desired.pitch - neckPitch, -headPitchLimit, headPitchLimit);
  return {
    neck: { yaw: neckYaw, pitch: neckPitch },
    head: { yaw: headYaw, pitch: headPitch },
    remaining: { yaw: desired.yaw - neckYaw - headYaw, pitch: desired.pitch - neckPitch - headPitch }
  };
}

/** Konumdan yaw/pitch (karakter yerel uzayı; +z ileri, +y yukarı). */
export function lookAngles(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const horizontal = Math.hypot(dx, dz);
  return {
    yaw: Math.atan2(dx, dz),
    pitch: -Math.atan2(dy, horizontal)
  };
}

export const IK_LIMITS = Object.freeze({
  /** Diz/kol en fazla bu kadar kırılır (radyan) — eklem ters bükülmesin. */
  maxJointBend: (150 * Math.PI) / 180,
  /** Kafa dikey bakış sınırı. */
  headPitch: (28 * Math.PI) / 180,
  /** Boyun dikey bakış sınırı. */
  neckPitch: (12 * Math.PI) / 180,
  /** Yürüyüş adım uzunluğu (m) ve ayak kaldırma yüksekliği. */
  stride: 0.42,
  lift: 0.11,
  /** Gövdenin dönüş açısal hızı (rad/s) — ani yön sıçramasını engeller. */
  turnRate: Math.PI,
  /** Bilek yere paralel kalsın diye eklenecek en büyük düzeltme (rad). */
  maxAnkleCompensation: (35 * Math.PI) / 180
});

