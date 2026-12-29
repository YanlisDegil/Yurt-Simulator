/**
 * OTOMATİK KALİTE DENETLEYİCİSİ (YS-05-03, AUTO-001…003).
 *
 * Denetim 05'in itirazı: eski kod sabit 90 örnek tutuyordu, bu yüzden "2 saniyelik
 * pencere" cihaz FPS'ine göre 1.5–6 s arasında değişiyordu ve menü açıkken de
 * ölçüm topluyordu. Burada:
 *   • pencere ZAMAN tabanlı (config.sampleWindow),
 *   • ölçüm yalnızca `active` (oyun çalışıyor + sekme görünür) iken yapılır,
 *   • iki değişim arası en az config.minChangeInterval,
 *   • otomatik yükseltme sayısı sınırlı ve kullanıcı ayarında sıfırlanır,
 *   • ortalama ile birlikte p95 de raporlanır.
 *
 * Saf modül: DOM/Three.js yok → Node'da tam olarak test edilir.
 */

import { AUTO_QUALITY } from '../config.js';

export const QUALITY_ORDER = Object.freeze(['low', 'medium', 'high']);

export function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return sorted[index];
}

export function createQualityController({
  order = QUALITY_ORDER,
  start = AUTO_QUALITY.startProfile,
  config = AUTO_QUALITY
} = {}) {
  const steps = [...order];
  let profileId = steps.includes(start) ? start : steps[Math.min(1, steps.length - 1)];
  let samples = [];
  let windowMs = 0;
  let sinceChangeMs = 0;
  let upgrades = 0;
  let last = { average: 0, p95: 0, samples: 0 };
  let lastDecision = null;

  const windowTargetMs = config.sampleWindow * 1000;
  const minSamples = config.minSamples || 20;
  const minChangeMs = config.minChangeInterval * 1000;
  const maxUpgrades = config.maxUpgrades ?? 2;

  function resetWindow() {
    samples = [];
    windowMs = 0;
  }

  /**
   * @param {number} dtMs kare süresi (ms)
   * @param {{active?: boolean}} options active=false → pencere sıfırlanır (menü/sekme gizli)
   * @returns {null | {type:'down'|'up', profileId:string, average:number, p95:number}}
   */
  function sample(dtMs, { active = true } = {}) {
    if (!active) {
      resetWindow();
      sinceChangeMs = 0;
      return null;
    }
    const dt = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;
    samples.push(dt);
    windowMs += dt;
    sinceChangeMs += dt;
    if (windowMs < windowTargetMs || samples.length < minSamples) return null;

    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const p95 = percentile(samples, 0.95);
    last = { average, p95, samples: samples.length };
    resetWindow();

    if (sinceChangeMs < minChangeMs) return null;

    const index = steps.indexOf(profileId);
    const from = profileId;
    if (average > config.downshiftFrameMs && index > 0) {
      profileId = steps[index - 1];
      sinceChangeMs = 0;
      lastDecision = { type: 'down', from, profileId, average, p95 };
      return lastDecision;
    }
    if (average < config.upshiftFrameMs && index < steps.length - 1 && upgrades < maxUpgrades) {
      upgrades += 1;
      profileId = steps[index + 1];
      sinceChangeMs = 0;
      lastDecision = { type: 'up', from, profileId, average, p95 };
      return lastDecision;
    }
    return null;
  }

  function setProfile(id, { manual = false } = {}) {
    if (!steps.includes(id)) return false;
    profileId = id;
    resetWindow();
    sinceChangeMs = 0;
    last = { average: 0, p95: 0, samples: 0 };
    if (manual) upgrades = 0;
    return true;
  }

  function reset() {
    resetWindow();
    sinceChangeMs = 0;
    upgrades = 0;
    last = { average: 0, p95: 0, samples: 0 };
    lastDecision = null;
  }

  return {
    sample,
    setProfile,
    reset,
    get profileId() {
      return profileId;
    },
    get stats() {
      return last;
    },
    get upgradesUsed() {
      return upgrades;
    },
    get lastDecision() {
      return lastDecision;
    }
  };
}
