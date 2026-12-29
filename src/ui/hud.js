/**
 * HUD — kat/oda bilgisi, etkileşim ipucu, kısa bildirimler ve hata ayıklama paneli.
 * Tüm metinler Türkçedir; kimlikler dilden bağımsız kalır.
 */

export function createHud() {
  const floorEl = document.getElementById('hud-floor');
  const roomEl = document.getElementById('hud-room');
  const hintEl = document.getElementById('hud-hint');
  const toastEl = document.getElementById('toast');
  const fpsEl = document.getElementById('hud-fps');
  const debugEl = document.getElementById('debug-panel');
  let toastTimer = 0;
  let hintTimer = 0;

  function setLocation(floorLabel, roomLabel) {
    if (floorEl) floorEl.textContent = floorLabel || '—';
    if (roomEl) roomEl.textContent = roomLabel || 'Koridor';
  }

  function setHint(text) {
    if (!hintEl) return;
    if (text) {
      hintEl.textContent = text;
      hintEl.classList.add('is-visible');
      hintTimer = 0.35;
    } else if (hintTimer > 0) {
      hintTimer -= 1 / 60;
      if (hintTimer <= 0) hintEl.classList.remove('is-visible');
    }
  }

  function toast(text, seconds = 2.6) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), seconds * 1000);
  }

  function setFps(value) {
    if (!fpsEl) return;
    fpsEl.textContent = `${Math.round(value)} FPS`;
  }

  function setDebug(visible, text = '') {
    if (!debugEl) return;
    debugEl.classList.toggle('is-visible', visible);
    if (text) debugEl.textContent = text;
  }

  return { setLocation, setHint, toast, setFps, setDebug };
}
