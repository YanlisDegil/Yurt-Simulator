/**
 * AYARLAR — kullanıcı tercihleri (Tur A: hassasiyet, Y ekseni, görüş açısı, kalite).
 *
 * Saf modül: DOM yok, Node'da test edilir. Depolama anahtarı `STORAGE_KEYS.settings`;
 * bozuk/eski kayıtlar `normalizeSettings` ile güvenli varsayılanlara çevrilir.
 */

export const SETTINGS_LIMITS = Object.freeze({
  mouseSensitivity: Object.freeze({ min: 0.4, max: 2.2, step: 0.05 }),
  touchSensitivity: Object.freeze({ min: 0.5, max: 2.0, step: 0.05 }),
  fov: Object.freeze({ min: 65, max: 85, step: 1 })
});

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto',
  mouseSensitivity: 1,
  touchSensitivity: 1,
  invertY: false,
  fov: 72
});

export const QUALITY_MODES = Object.freeze(['auto', 'low', 'medium', 'high']);

function clamp(value, { min, max }, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

/** Ham (localStorage'den gelen) ayarları doğrular; bilinmeyen alanlar atılır. */
export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const quality = QUALITY_MODES.includes(source.quality) ? source.quality : DEFAULT_SETTINGS.quality;
  return {
    quality,
    mouseSensitivity: Number(
      clamp(source.mouseSensitivity, SETTINGS_LIMITS.mouseSensitivity, DEFAULT_SETTINGS.mouseSensitivity).toFixed(2)
    ),
    touchSensitivity: Number(
      clamp(source.touchSensitivity, SETTINGS_LIMITS.touchSensitivity, DEFAULT_SETTINGS.touchSensitivity).toFixed(2)
    ),
    invertY: source.invertY === true,
    fov: Math.round(clamp(source.fov, SETTINGS_LIMITS.fov, DEFAULT_SETTINGS.fov))
  };
}

export function serializeSettings(settings) {
  return JSON.stringify(normalizeSettings(settings));
}

/**
 * Ayarları kameraya/dokunmatiğe çevirir (saf hesap, test edilebilir).
 * `input.js` bu değerleri kendi durumuna yazar.
 */
export function settingsToInput(settings) {
  const clean = normalizeSettings(settings);
  return {
    sensitivity: 0.0022 * clean.mouseSensitivity,
    touchSensitivity: 1.25 * clean.touchSensitivity,
    invertY: clean.invertY,
    fov: clean.fov
  };
}
