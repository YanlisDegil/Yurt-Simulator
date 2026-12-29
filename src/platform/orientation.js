/**
 * YÖN (ORIENTATION) KAPISI — telefonlarda oyun yatay açılır (kart 209/219).
 *
 * Web tarafında yönü zorlamanın iki yolu var:
 *   1. Tam ekran + `screen.orientation.lock('landscape')` — Android Chrome destekler,
 *      kullanıcı jesti (düğme dokunuşu) gerektirir.
 *   2. Desteklenmiyorsa (iOS Safari) "telefonu yatay çevir" kapısı: oyun duraklar,
 *      cihaz yataya dönünce kaldığı yerden devam eder.
 *
 * Karar mantığı (`classifyViewport`, `needsLandscape`) saf ve test edilebilir;
 * DOM tarafı yalnızca bu kararı uygular.
 */

export const ORIENTATION_STATES = Object.freeze({
  DESKTOP: 'desktop',
  LANDSCAPE: 'landscape-phone',
  PORTRAIT: 'portrait-phone'
});

export function classifyViewport({ width = 0, height = 0, coarsePointer = false } = {}) {
  if (!coarsePointer) return ORIENTATION_STATES.DESKTOP;
  return width >= height ? ORIENTATION_STATES.LANDSCAPE : ORIENTATION_STATES.PORTRAIT;
}

export function needsLandscape(context) {
  return classifyViewport(context) === ORIENTATION_STATES.PORTRAIT;
}

export function isTouchPhone({ coarsePointer = false, maxTouchPoints = 0 } = {}) {
  return Boolean(coarsePointer) || maxTouchPoints > 0;
}

/**
 * DOM denetleyicisi: yön değişimini izler, tam ekran + yön kilidi dener.
 * @returns {{state:string, update:Function, isPortrait:Function, requestLandscape:Function, dispose:Function}}
 */
export function createOrientationGate({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  coarsePointer = false,
  onChange = () => {}
} = {}) {
  const viewport = () => ({
    width: win?.innerWidth ?? 0,
    height: win?.innerHeight ?? 0,
    coarsePointer
  });

  let current = classifyViewport(viewport());

  function update() {
    const next = classifyViewport(viewport());
    if (next !== current) {
      const previous = current;
      current = next;
      onChange(next, previous);
    }
    return current;
  }

  async function requestLandscape() {
    const result = { fullscreen: false, locked: false, error: null };
    if (!doc || !win) return result;
    try {
      const root = doc.documentElement;
      if (!doc.fullscreenElement && typeof root?.requestFullscreen === 'function') {
        await root.requestFullscreen({ navigationUI: 'hide' });
        result.fullscreen = true;
      }
    } catch (error) {
      result.error = error?.message || String(error);
    }
    try {
      const orientation = win.screen?.orientation;
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        result.locked = true;
      }
    } catch (error) {
      result.error = result.error || error?.message || String(error);
    }
    update();
    return result;
  }

  function isPortrait() {
    return update() === ORIENTATION_STATES.PORTRAIT;
  }

  const onViewportChange = () => update();
  win?.addEventListener?.('resize', onViewportChange);
  win?.addEventListener?.('orientationchange', onViewportChange);

  return {
    get state() {
      return current;
    },
    update,
    isPortrait,
    requestLandscape,
    dispose() {
      win?.removeEventListener?.('resize', onViewportChange);
      win?.removeEventListener?.('orientationchange', onViewportChange);
    }
  };
}
