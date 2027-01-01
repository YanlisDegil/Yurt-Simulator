/**
 * BAKIŞ (look) MATEMATİĞİ — saf fonksiyonlar, test edilebilir.
 *
 * Kullanıcı şikâyetleri (bkz. görev listesi 7):
 *  - "Fareyi çok az hareket ettirdiğimde kamera aşırı hızlı dönüyor." → tarayıcı
 *    fare kilidini geri verdiğinde tek bir `movementX` olayında binlerce piksel
 *    raporluyor. Olay başına piksel deltası sınırlanır.
 *  - "Kamera bazen dönmüyor." → kilit yokken biriken delta ya da eski delta
 *    kayboluyordu; kilit değişiminde tampon sıfırlanır ve kilide dönüldükten
 *    sonraki ilk olay yutulur.
 *  - Dikey bakış kontrollü olmalı → `pitchLimit` ile sınırlanır.
 */

/** Bir fare olayında kabul edilen en büyük piksel deltası. */
export const MAX_MOUSE_DELTA = 96;
/** Kilit kurulduktan sonra yutulan ilk olay sayısı. */
export const SKIP_AFTER_LOCK = 1;

export function clampMouseDelta(value, limit = MAX_MOUSE_DELTA) {
  const number = Number.isFinite(value) ? value : 0;
  if (number > limit) return limit;
  if (number < -limit) return -limit;
  return number;
}

/**
 * Ham fare/touch deltasını bakış açısına çevirir.
 * `invertY` burada uygulanır; oyuncu tarafında tekrar çevrilmez.
 */
export function lookDelta({ dx, dy, sensitivity, invertY = false, limit = MAX_MOUSE_DELTA }) {
  const scale = Number.isFinite(sensitivity) && sensitivity > 0 ? sensitivity : 0;
  return {
    x: clampMouseDelta(dx, limit) * scale,
    y: clampMouseDelta(dy, limit) * scale * (invertY ? -1 : 1)
  };
}

/** Dikey bakışı sınırlar (radyan). */
export function clampPitch(pitch, limit) {
  const value = Number.isFinite(pitch) ? pitch : 0;
  const cap = Number.isFinite(limit) && limit > 0 ? limit : Math.PI / 2;
  return Math.max(-cap, Math.min(cap, value));
}

/**
 * Kilit kaybında oyunu duraklatmalı mıyız?
 * Konuşma paneli ya da harita kasıtlı olarak fare kilidini bırakır; bu durumda
 * oyun menüsü açılmaz (görev listesi 6).
 */
export function shouldPauseOnUnlock({ running, dialogueOpen = false, mapOpen = false, intentional = false }) {
  if (!running) return false;
  if (dialogueOpen || mapOpen) return false;
  if (intentional) return false;
  return true;
}

/** Konuşma paneli açıkken ESC yalnızca paneli kapatır, oyun menüsünü açmaz. */
export function escapeAction({ dialogueOpen = false, mapOpen = false }) {
  if (dialogueOpen) return 'dialogue-close';
  if (mapOpen) return 'map-close';
  return 'pause';
}
