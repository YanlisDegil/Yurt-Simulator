/**
 * OYUNCU GÜVENLİĞİ (ALAN 21)
 *
 * İki iş yapar:
 *  1. Bir konumun "güvenli duruş" olup olmadığını söyler (altında yürünebilir yüzey,
 *     kapsül duvara gömülü değil, baş üstü açıklığı yeterli).
 *  2. Düşme sonrası en yakın güvenli noktayı arar (spiral tarama) ve dünya bozuksa
 *     katın koridoruna / doğuş noktasına düşer.
 *
 * Three.js bağımlılığı yoktur; `createPhysicsWorld` API'si ile çalışır.
 */

export const SAFETY = Object.freeze({
  /** Bu kotun altına düşen oyuncu kurtarılır (bodrum -3.2 m). */
  killY: -12,
  /** Güvenli nokta ararken en fazla bu yarıçapta taranır (m). */
  searchRadius: 3.2,
  ringStep: 0.35,
  samples: 12,
  /** Duruş için gereken en az baş üstü açıklığı (m). */
  headroom: 1.7
});

/**
 * @returns {{safe:boolean, y:number|null, reason:string}}
 */
export function inspectStanding(physics, position, radius, height, stepUp = 0.4) {
  if (!physics || !position) return { safe: false, y: null, reason: 'fizik-yok' };
  if (!Number.isFinite(position.x) || !Number.isFinite(position.z)) {
    return { safe: false, y: null, reason: 'gecersiz-konum' };
  }
  const fromY = Number.isFinite(position.y) ? position.y : 0;
  const floor = physics.floorAt(position.x, position.z, fromY + 0.5, stepUp);
  if (!floor) return { safe: false, y: null, reason: 'zemin-yok' };
  const feetY = floor.y;
  const ceiling = physics.ceilingAt(position.x, position.z, feetY + 0.05, radius);
  if (ceiling - feetY < SAFETY.headroom) {
    return { safe: false, y: feetY, reason: 'tavan-alcak' };
  }
  if (physics.isFree && !physics.isFree(position.x, feetY, position.z, radius, height)) {
    return { safe: false, y: feetY, reason: 'gövde-gömülü' };
  }
  return { safe: true, y: feetY, reason: 'uygun' };
}

/**
 * Düşen oyuncu için en yakın güvenli nokta. `around` genelde son güvenli konumdur.
 * Bulunamazsa `null` döner; çağıran taraf kat koridoruna veya doğuş noktasına düşer.
 */
export function findSafeSpot(physics, around, radius, height, options = {}) {
  const killY = options.killY ?? SAFETY.killY;
  const base = {
    x: around?.x ?? 0,
    y: Number.isFinite(around?.y) ? around.y : 0,
    z: around?.z ?? 0
  };
  const own = inspectStanding(physics, base, radius, height);
  if (own.safe && own.y > killY) return { x: base.x, y: own.y, z: base.z, reason: 'ayni-nokta' };

  const maxRadius = options.searchRadius ?? SAFETY.searchRadius;
  const ringStep = options.ringStep ?? SAFETY.ringStep;
  const samples = options.samples ?? SAFETY.samples;
  for (let r = ringStep; r <= maxRadius + 1e-6; r += ringStep) {
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2;
      const candidate = {
        x: base.x + Math.cos(angle) * r,
        y: base.y,
        z: base.z + Math.sin(angle) * r
      };
      const check = inspectStanding(physics, candidate, radius, height);
      if (check.safe && check.y > killY) {
        return { x: candidate.x, y: check.y, z: candidate.z, reason: 'yakin-nokta' };
      }
    }
  }
  return null;
}

/**
 * Düşme düzeltmesi: oyuncu dünya dışına düştüyse güvenli noktaya taşır.
 * Dönüş `null` ise konum değişmedi.
 */
export function recoverFromFall(physics, state, lastSafe, radius, height, options = {}) {
  if (!state || state.y > (options.killY ?? SAFETY.killY)) return null;
  const spot =
    findSafeSpot(physics, lastSafe ?? state, radius, height, options) ??
    findSafeSpot(physics, options.spawn ?? lastSafe ?? state, radius, height, options);
  if (!spot) return null;
  state.x = spot.x;
  state.y = spot.y;
  state.z = spot.z;
  state.vy = 0;
  return spot;
}
