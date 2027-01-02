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
  const clockTimeEl = document.getElementById('hud-clock-time');
  const clockPhaseEl = document.getElementById('hud-clock-phase');
  const moneyEl = document.getElementById('hud-money');
  const questChipEl = document.getElementById('hud-quest-chip');
  const debugEl = document.getElementById('debug-panel');
  let toastTimer = 0;
  let hintTimer = 0;

  function setLocation(floorLabel, roomLabel) {
    if (floorEl) floorEl.textContent = floorLabel || '—';
    if (roomEl) roomEl.textContent = roomLabel || 'Koridor';
  }

  /**
   * Para ve aktif görev özeti (r20 · Aşama 2). Değer değişmediyse DOM'a
   * dokunulmaz: her karede yazmak gereksiz yeniden düzenlemeye yol açardı.
   */
  let lastMoney = null;
  let lastQuest = null;
  function setWallet(value, questLabel = '') {
    if (moneyEl && value !== lastMoney) {
      lastMoney = value;
      moneyEl.textContent = `${value} ₺`;
      moneyEl.classList.toggle('is-low', value < 50);
    }
    if (questChipEl && questLabel !== lastQuest) {
      lastQuest = questLabel;
      questChipEl.textContent = questLabel || 'Görev yok';
    }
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

  /** Saat ve program penceresi (etüt/teneffüs). */
  function setClock(snapshot) {
    if (!snapshot) return;
    if (clockTimeEl) clockTimeEl.textContent = snapshot.text;
    if (clockPhaseEl) {
      clockPhaseEl.textContent = snapshot.phaseLabel;
      clockPhaseEl.classList.toggle('is-study', Boolean(snapshot.study));
    }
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

  return {
    setWallet, setLocation, setHint, toast, setFps, setDebug, setClock };
}
