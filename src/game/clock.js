/**
 * OYUN SAATİ — etüt/teneffüs/izin programının tek kaynağı.
 *
 * Ana kurallar (master prompt):
 *   • etüt 19:00–20:00
 *   • teneffüs 20:15'te başlar
 *   • ikinci etüt 20:15–21:30
 * Bu modül yalnızca **zamanı** yönetir; kim nerede duracak kararı `npc-system.js`
 * içinde verilir. Saf ve deterministik: aynı tohum + aynı adım → aynı saat.
 */

export const DAY_MINUTES = 24 * 60;

/** Oyun içi dakika → "HH:MM" metni. */
export function formatClock(totalMinutes) {
  const minutes = ((Math.floor(totalMinutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "19:00" → 1140 */
export function parseClock(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Program pencereleri. `start`/`end` dakika cinsinden; end hariç.
 * Sıra önemlidir: ilk eşleşen pencere döner.
 */
export const SCHEDULE_WINDOWS = Object.freeze([
  { id: 'lights-out', label: 'Işıklar kapalı', start: 23 * 60 + 30, end: 6 * 60 + 30 },
  { id: 'morning', label: 'Sabah hazırlığı', start: 6 * 60 + 30, end: 7 * 60 + 30 },
  { id: 'breakfast', label: 'Kahvaltı', start: 7 * 60 + 30, end: 8 * 60 + 30 },
  { id: 'school', label: 'Ders', start: 8 * 60 + 30, end: 16 * 60 },
  { id: 'free', label: 'Serbest zaman', start: 16 * 60, end: 19 * 60 },
  { id: 'study-1', label: 'Birinci etüt', start: 19 * 60, end: 20 * 60 },
  { id: 'break', label: 'Teneffüs', start: 20 * 60, end: 20 * 60 + 15 },
  { id: 'study-2', label: 'İkinci etüt', start: 20 * 60 + 15, end: 21 * 60 + 30 },
  { id: 'evening', label: 'Akşam serbest', start: 21 * 60 + 30, end: 23 * 60 + 30 }
]);

/** Verilen dakika için program penceresi. */
export function windowAt(totalMinutes) {
  const minutes = ((totalMinutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  for (const window of SCHEDULE_WINDOWS) {
    const wraps = window.start > window.end;
    const inside = wraps ? minutes >= window.start || minutes < window.end : minutes >= window.start && minutes < window.end;
    if (inside) return window;
  }
  return { id: 'evening', label: 'Akşam serbest', start: 23 * 60 + 30, end: 23 * 60 + 30 };
}

export const STUDY_WINDOW_IDS = Object.freeze(['study-1', 'study-2']);

export function isStudyWindow(id) {
  return STUDY_WINDOW_IDS.includes(id);
}

/** Bir sonraki pencereye kalan dakika (HUD için). */
export function minutesUntilNextWindow(totalMinutes) {
  const minutes = ((totalMinutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const current = windowAt(minutes);
  if (current.start === current.end) return 0;
  const wraps = current.start > current.end;
  const remaining = wraps ? (current.end - minutes + DAY_MINUTES) % DAY_MINUTES : current.end - minutes;
  return Math.max(0, remaining);
}

/**
 * Oyun saati. `scale` = 1 gerçek saniyede kaç oyun dakikası.
 * Varsayılan 1 dk/s → etüt 19:00'dan 21:30'a 150 saniyede varılır (demo temposu).
 */
export function createGameClock({ startMinutes = 18 * 60 + 40, scale = 1 } = {}) {
  let minutes = ((startMinutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  let paused = false;

  return {
    get minutes() {
      return minutes;
    },
    get scale() {
      return scale;
    },
    text() {
      return formatClock(minutes);
    },
    window() {
      return windowAt(minutes);
    },
    phaseId() {
      return windowAt(minutes).id;
    },
    isStudy() {
      return isStudyWindow(windowAt(minutes).id);
    },
    minutesUntilNext() {
      return minutesUntilNextWindow(minutes);
    },
    setMinutes(value) {
      minutes = ((value % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
      return minutes;
    },
    advanceGameMinutes(delta) {
      minutes = ((minutes + delta) % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;
      return minutes;
    },
    /** Kare başına ilerlet: dt saniye. */
    tick(dt) {
      if (paused || !Number.isFinite(dt) || dt <= 0) return minutes;
      minutes = ((minutes + dt * scale) % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;
      return minutes;
    },
    pause(value = true) {
      paused = Boolean(value);
    },
    snapshot() {
      const window = windowAt(minutes);
      return {
        minutes,
        text: formatClock(minutes),
        phaseId: window.id,
        phaseLabel: window.label,
        study: isStudyWindow(window.id),
        untilNext: minutesUntilNextWindow(minutes)
      };
    }
  };
}
