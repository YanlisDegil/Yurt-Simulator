/**
 * RENDER YAŞAM DÖNGÜSÜ — GPU bağlamının tek doğruluk kaynağı (YS-05-01/02).
 *
 * Kural: WebGLRenderer uygulama ömrü boyunca TEK kez kurulur. Kalite değişimi
 * bu makinede ayrı bir durum değildir; yalnızca bağlam kaybı/kurtarma geçişleri
 * burada modellenir. Saf modül: DOM ve Three.js bağımlılığı yok → Node'da test edilir.
 *
 *   booting ──▶ ready ──▶ suspended ──▶ ready
 *                 │            │
 *                 └──▶ lost ◀──┘
 *                        │
 *                        ├──▶ restoring ──▶ ready
 *                        └──▶ failed ──▶ booting (kullanıcı yeniden dener)
 */

export const LIFECYCLE_STATES = Object.freeze({
  BOOTING: 'booting',
  READY: 'ready',
  SUSPENDED: 'suspended',
  LOST: 'lost',
  RESTORING: 'restoring',
  FAILED: 'failed'
});

const TRANSITIONS = Object.freeze({
  booting: ['ready', 'failed'],
  ready: ['suspended', 'lost', 'failed'],
  suspended: ['ready', 'lost', 'failed'],
  lost: ['restoring', 'failed', 'booting'],
  restoring: ['ready', 'lost', 'failed'],
  failed: ['booting']
});

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

export function createLifecycle(initial = LIFECYCLE_STATES.BOOTING) {
  if (!TRANSITIONS[initial]) throw new Error(`Bilinmeyen yaşam döngüsü durumu: ${initial}`);
  let state = initial;
  const listeners = new Set();

  function to(next, reason = '') {
    if (!canTransition(state, next)) return false;
    const from = state;
    state = next;
    for (const listener of [...listeners]) {
      try {
        listener({ from, to: next, reason });
      } catch (error) {
        console.error('Yaşam döngüsü dinleyicisi hata verdi:', error);
      }
    }
    return true;
  }

  return {
    get state() {
      return state;
    },
    get isPlayable() {
      return state === LIFECYCLE_STATES.READY;
    },
    can(next) {
      return canTransition(state, next);
    },
    to,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    describe() {
      return `${state}`;
    }
  };
}
