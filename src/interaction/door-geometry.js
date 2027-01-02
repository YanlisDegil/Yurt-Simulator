/**
 * KAPI GEOMETRİSİ — saf matematik (Three.js yok, DOM yok).
 * Kanat görseli, kanat çarpışma kutusu ve testler aynı fonksiyonları kullanır.
 */

export const LEAF_THICKNESS = 0.046;
export const MAX_ANGLE = Math.PI * 0.52; // ~93.6°

const EPS = 1e-9;

export function rotateDir(dir, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: dir.x * cos + dir.z * sin,
    z: -dir.x * sin + dir.z * cos
  };
}

/**
 * Kanadın hangi yöne döneceğini belirler: (dir × normal)_y.
 * `dir` ve `normal` dik olduğu için nokta çarpımı sıfır verir; yön bilgisi çaprazdan gelir.
 */
export function swingSign(dir, normal) {
  return Math.sign(dir.z * normal.x - dir.x * normal.z) || 1;
}

/** Kanadın açılma yönünde dönmüş hâli (görsel ve çarpışma aynı sonucu kullanır). */
export function openLeafDir(dir, normal, angle) {
  return rotateDir(dir, swingSign(dir, normal) * angle);
}

export function leafEnd(hinge, dir, width, angle) {
  const rotated = rotateDir(dir, angle);
  return {
    ax: hinge.x,
    az: hinge.z,
    bx: hinge.x + rotated.x * width,
    bz: hinge.z + rotated.z * width,
    dir: rotated
  };
}

/** Kanadın dünya koordinatındaki eksen hizalı kutusu (çarpışma için). */
export function leafBox(hinge, dir, width, angle, thickness = LEAF_THICKNESS) {
  const end = leafEnd(hinge, dir, width, angle);
  const half = thickness / 2;
  return {
    minX: Math.min(end.ax, end.bx) - half,
    maxX: Math.max(end.ax, end.bx) + half,
    minZ: Math.min(end.az, end.bz) - half,
    maxZ: Math.max(end.az, end.bz) + half,
    ax: end.ax,
    az: end.az,
    bx: end.bx,
    bz: end.bz
  };
}

/** Noktanın doğru parçasına en kısa uzaklığı (XZ düzleminde). */
export function pointSegmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared < EPS) return Math.hypot(px - ax, pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / lengthSquared;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/**
 * Kanat verilen açıdayken oyuncu kapsülüne değiyor mu?
 * `radius` oyuncu yarıçapıdır; kanat kalınlığının yarısı eklenir.
 */
export function leafHitsCircle(hinge, dir, width, angle, circle, radius, thickness = LEAF_THICKNESS) {
  const end = leafEnd(hinge, dir, width, angle);
  const distance = pointSegmentDistance(circle.x, circle.z, end.ax, end.az, end.bx, end.bz);
  return distance < radius + thickness / 2;
}

/** 0..1 arası açılma oranında kanat açısı. */
export function angleForRatio(ratio) {
  return Math.max(0, Math.min(1, ratio)) * MAX_ANGLE;
}

/**
 * Kapı merkezinden bakıldığında oyuncunun kanat yayının içinde olup olmadığı.
 * Yay: kapının normal yönünde, kanat genişliği kadar.
 */
export function insideSwingZone(center, normal, width, player) {
  const dx = player.x - center.x;
  const dz = player.z - center.z;
  const distance = Math.hypot(dx, dz);
  if (distance > width * 1.4 + 0.6) return false;
  const forward = dx * normal.x + dz * normal.z;
  return forward > -0.25 && distance < width + 0.45;
}

/**
 * Kanat yolu engellendiğinde hedef durumu belirler (YS-05-08 davranışı).
 * Kapı oyuncuya çarpmak üzereyse: eşik süresine kadar beklenir, sonra kanat
 * geldiği yöne geri döner. Böylece ne oyuncunun içinden geçer ne de sonsuza
 * kadar kilitli kalır.
 *
 * @returns {{target:number, reversed:boolean}}
 */
export function resolveBlockedSwing(open, target, blockedSeconds, threshold = 0.35) {
  if (blockedSeconds < threshold) return { target, reversed: false };
  const reversedTarget = open < target ? 0 : 1;
  return { target: reversedTarget, reversed: true };
}

/**
 * Bakış doğrultusunda seçilebilir kapı (ALAN 18).
 * - menzil dışındaki kapı seçilmez
 * - bakış açısı `aimDot` altındaysa seçilmez
 * - `occluded(door, t)` geri çağrısı aradaki duvarı bildirirse kapı seçilmez
 *   (böylece duvarın arkasındaki kapı "içinden" seçilemez)
 */
export function pickDoor(doors, position, forward, options = {}) {
  const reach = options.reach ?? 2.4;
  const aimDot = options.aimDot ?? 0.55;
  const occluded = options.occluded ?? null;
  let best = null;
  let bestScore = Infinity;
  for (const door of doors) {
    const baseY = door.elevation ?? 0;
    const doorHeight = door.height ?? 2.1;
    if (position.y > baseY + doorHeight + 0.4 || position.y < baseY - 1.2) continue;
    const dx = door.center.x - position.x;
    const dz = door.center.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > reach) continue;
    const facing = (dx * forward.x + dz * forward.z) / (distance || 1);
    if (facing < aimDot) continue;
    if (occluded && occluded(door, distance)) continue;
    const score = distance - facing * 1.2;
    if (score < bestScore) {
      bestScore = score;
      best = door;
    }
  }
  return best;
}
