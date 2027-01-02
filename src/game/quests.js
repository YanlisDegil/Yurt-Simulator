/**
 * GÖREV SİSTEMİ (r20 · Aşama 2)
 *
 * Durum makinesi:
 *   available → offered → active → completed
 *                 ↘ declined (ertesi gün yeniden teklif edilebilir)
 *
 * Kurallar (tasarım belgesi Ek A):
 * - Konuşma tek başına görev başlatmaz: `offer()` → oyuncu `accept()`/`decline()`.
 * - Her adım dünyada gerçek bir iştir (`notify` olaylarıyla ilerler).
 * - Ödül bir kez verilir; tamamlanan görev yeniden açılmaz.
 * - Ön koşullar: görev(ler), saat penceresi, güven, para, eşya, bayrak.
 * - Günlük görevler gün değişince yeniden açılır.
 */

import { QUEST_DEFINITIONS, questDefinition } from '../data/quests.js';
import { windowAt } from './clock.js';
import {
  addItem,
  addMoney,
  changeTrust,
  flagOf,
  hasItem,
  pushLog,
  setFlag,
  spend,
  trustOf
} from './state.js';

export const QUEST_STATUS = Object.freeze({
  AVAILABLE: 'available',
  OFFERED: 'offered',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  DECLINED: 'declined'
});

function requirementsMet(quest, state, clockMinutes) {
  const req = quest.requires ?? {};

  if (Array.isArray(req.quests)) {
    for (const id of req.quests) {
      if (state.quests[id]?.status !== QUEST_STATUS.COMPLETED) return false;
    }
  }
  if (req.trust) {
    for (const [npcId, value] of Object.entries(req.trust)) {
      if (trustOf(state, npcId) < value) return false;
    }
  }
  if (req.trusts) {
    for (const [npcId, value] of Object.entries(req.trusts)) {
      if (trustOf(state, npcId) < value) return false;
    }
  }
  if (Array.isArray(req.window)) {
    const phase = windowAt(clockMinutes).id;
    if (!req.window.includes(phase)) return false;
  }
  if (Number.isFinite(req.money) && state.money < req.money) return false;
  if (req.item && !hasItem(state, req.item)) return false;
  if (Array.isArray(req.items)) {
    for (const id of req.items) if (!hasItem(state, id)) return false;
  }
  if (req.flags) {
    for (const [key, value] of Object.entries(req.flags)) {
      if (flagOf(state, key) !== value) return false;
    }
  }
  return true;
}

function stepMatches(step, event) {
  if (!step || !event) return false;
  if (step.kind !== event.kind) return false;
  if (step.kind === 'pay') return Number(event.amount) >= step.amount;
  if (step.target && event.target) return step.target === event.target;
  return true;
}

/**
 * @param {{state: object, definitions?: Array, clockMinutes?: () => number,
 *          onChange?: Function}} options
 */
export function createQuestSystem({
  state,
  definitions = QUEST_DEFINITIONS,
  clockMinutes = () => 0,
  onChange = null
} = {}) {
  const byId = new Map(definitions.map((quest) => [quest.id, quest]));

  function record(id) {
    if (!state.quests[id]) {
      state.quests[id] = { status: QUEST_STATUS.AVAILABLE, step: 0, startedDay: state.day, doneSteps: [] };
    }
    return state.quests[id];
  }

  function definitionOf(id) {
    return byId.get(id) ?? null;
  }

  /** Görev bugün teklif edilebilir mi? (durum + ön koşullar + günlük sıfırlama) */
  function isAvailable(id, minutes = clockMinutes()) {
    const quest = definitionOf(id);
    if (!quest) return false;
    const entry = state.quests[id];
    if (!entry) return requirementsMet(quest, state, minutes);
    if (entry.status === QUEST_STATUS.COMPLETED) {
      // Günlük görevler ertesi gün yeniden açılır.
      return Boolean(quest.daily) && state.day > entry.startedDay;
    }
    if (entry.status === QUEST_STATUS.DECLINED) {
      return state.day > entry.startedDay && requirementsMet(quest, state, minutes);
    }
    return false;
  }

  function availableFor(npcId, minutes = clockMinutes()) {
    return definitions
      .filter((quest) => quest.giver === npcId && isAvailable(quest.id, minutes))
      .map((quest) => ({ id: quest.id, title: quest.title, type: quest.type, chapter: quest.chapter }));
  }

  /** Teklif: durumu `offered` yapar (oyuncu henüz kabul etmedi). */
  function offer(id, minutes = clockMinutes()) {
    if (!isAvailable(id, minutes)) return null;
    const entry = record(id);
    entry.status = QUEST_STATUS.OFFERED;
    entry.startedDay = state.day;
    onChange?.({ kind: 'offer', id });
    return entry;
  }

  function accept(id) {
    const quest = definitionOf(id);
    if (!quest) return false;
    const entry = record(id);
    if (entry.status !== QUEST_STATUS.OFFERED && entry.status !== QUEST_STATUS.AVAILABLE) return false;
    entry.status = QUEST_STATUS.ACTIVE;
    entry.startedDay = state.day;
    entry.step = 0;
    entry.doneSteps = [];
    pushLog(state, { kind: 'quest', id, event: 'accept' });
    onChange?.({ kind: 'accept', id });
    return true;
  }

  function decline(id) {
    const entry = state.quests[id];
    if (!entry || entry.status !== QUEST_STATUS.OFFERED) return false;
    entry.status = QUEST_STATUS.DECLINED;
    entry.startedDay = state.day;
    onChange?.({ kind: 'decline', id });
    return true;
  }

  function currentStep(id) {
    const quest = definitionOf(id);
    const entry = state.quests[id];
    if (!quest || !entry) return null;
    return quest.steps[entry.step] ?? null;
  }

  function grantRewards(quest) {
    const rewards = quest.rewards ?? {};
    if (Number.isFinite(rewards.money) && rewards.money > 0) {
      addMoney(state, rewards.money, `görev:${quest.id}`);
    }
    if (Number.isFinite(rewards.reputation) && rewards.reputation !== 0) {
      state.reputation += rewards.reputation;
    }
    if (rewards.trust) {
      for (const [npcId, delta] of Object.entries(rewards.trust)) changeTrust(state, npcId, delta);
    }
    if (rewards.items) {
      for (const [itemId, count] of Object.entries(rewards.items)) addItem(state, itemId, count);
    }
    if (rewards.flags) {
      for (const [key, value] of Object.entries(rewards.flags)) setFlag(state, key, value);
    }
    state.stats.questsCompleted += 1;
  }

  /**
   * Dünya olayı: `{kind:'talk'|'visit'|'interact'|'item'|'pay'|'trade', target?, amount?}`
   * Aktif görevlerin o anki adımı eşleşirse ilerler; son adımda görev tamamlanır.
   */
  function notify(event) {
    const completed = [];
    const progressed = [];
    for (const [id, entry] of Object.entries(state.quests)) {
      if (entry.status !== QUEST_STATUS.ACTIVE) continue;
      const quest = definitionOf(id);
      if (!quest) continue;
      const step = quest.steps[entry.step];
      if (!stepMatches(step, event)) continue;

      // `pay` adımı gerçek bir harcamadır: para yetmezse adım ilerlemez.
      if (step.kind === 'pay' && !spend(state, step.amount, `görev:${id}`)) {
        continue;
      }

      const stepKey = `${entry.step}:${step.kind}`;
      if (!entry.doneSteps.includes(stepKey)) entry.doneSteps.push(stepKey);
      entry.step += 1;
      progressed.push({ id, step: entry.step, total: quest.steps.length });

      if (entry.step >= quest.steps.length) {
        entry.status = QUEST_STATUS.COMPLETED;
        grantRewards(quest);
        pushLog(state, { kind: 'quest', id, event: 'complete' });
        completed.push(id);
      }
    }
    if (progressed.length || completed.length) {
      onChange?.({ kind: 'progress', progressed, completed });
    }
    return { progressed, completed };
  }

  function list() {
    return definitions.map((quest) => {
      const entry = state.quests[quest.id];
      return {
        id: quest.id,
        title: quest.title,
        type: quest.type,
        chapter: quest.chapter,
        giver: quest.giver,
        status: entry?.status ?? (isAvailable(quest.id) ? QUEST_STATUS.AVAILABLE : 'locked'),
        step: entry?.step ?? 0,
        total: quest.steps.length,
        current: entry ? quest.steps[entry.step] ?? null : null
      };
    });
  }

  function active() {
    return list().filter((quest) => quest.status === QUEST_STATUS.ACTIVE);
  }

  function completed() {
    return list().filter((quest) => quest.status === QUEST_STATUS.COMPLETED);
  }

  function progressOf(id) {
    const quest = definitionOf(id);
    const entry = state.quests[id];
    if (!quest || !entry) return { step: 0, total: quest?.steps.length ?? 0 };
    return { step: entry.step, total: quest.steps.length };
  }

  return {
    state,
    definitions,
    isAvailable,
    availableFor,
    offer,
    accept,
    decline,
    notify,
    currentStep,
    progressOf,
    list,
    active,
    completed,
    definitionOf
  };
}
