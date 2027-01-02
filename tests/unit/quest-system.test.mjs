/**
 * GÖREV SİSTEMİ (r20 · Aşama 2) — durum makinesi, kilitler, ödüller.
 *
 * Kalite kapıları (Ek A.5):
 * - konuşma tek başına görev başlatmaz (teklif → kabul)
 * - ön koşullar (görev/saat/güven/para/eşya) tutmadan görev açılmaz
 * - ödül bir kez verilir; tamamlanan görev yeniden açılmaz
 * - günlük görevler ertesi gün tazelenir
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { QUEST_DEFINITIONS, QUEST_IDS, questDefinition, questsByGiver } from '../../src/data/quests.js';
import { createQuestSystem } from '../../src/game/quests.js';
import { addItem, createGameState, money, trustOf, addMoney } from '../../src/game/state.js';

const NPCS = [...new Set(QUEST_DEFINITIONS.map((quest) => quest.giver).filter(Boolean))];

function setup({ minutes = 20 * 60, money: cash = 400 } = {}) {
  const state = createGameState({ npcIds: NPCS });
  if (cash !== 120) {
    state.money = cash;
  }
  const changes = [];
  const quests = createQuestSystem({
    state,
    clockMinutes: () => minutes,
    onChange: (change) => changes.push(change)
  });
  return { state, quests, changes };
}

test('görev verisi: kimlikler tekil, her görevin adımları ve vereni tutarlı', () => {
  assert.equal(new Set(QUEST_IDS).size, QUEST_IDS.length, 'yinelenen görev kimliği');
  for (const quest of QUEST_DEFINITIONS) {
    assert.ok(quest.title && quest.brief, `${quest.id}: başlık/açıklama`);
    assert.ok(['main', 'side', 'daily', 'trade', 'social', 'funny', 'secret'].includes(quest.type), `${quest.id}: tür`);
    assert.ok(quest.steps.length >= 1, `${quest.id}: adım yok`);
    for (const step of quest.steps) {
      assert.ok(step.kind && step.hint, `${quest.id}: adım eksik`);
      if (['talk', 'visit', 'interact', 'item', 'trade'].includes(step.kind)) {
        assert.ok(step.target, `${quest.id}: hedefsiz ${step.kind}`);
      }
    }
    if (quest.type === 'secret') assert.equal(quest.giver, null, `${quest.id}: gizli görev verensiz olmalı`);
    else assert.ok(quest.giver, `${quest.id}: veren yok`);
  }
});

test('görev zinciri: her ön koşul tanımlı bir görevi işaret eder', () => {
  const ids = new Set(QUEST_IDS);
  for (const quest of QUEST_DEFINITIONS) {
    for (const required of quest.requires?.quests ?? []) {
      assert.ok(ids.has(required), `${quest.id}: bilinmeyen ön koşul ${required}`);
      assert.notEqual(required, quest.id, `${quest.id}: kendine bağımlı`);
    }
  }
  // Zincirde döngü olmamalı.
  const visiting = new Set();
  const done = new Set();
  function visit(id) {
    if (done.has(id)) return;
    assert.equal(visiting.has(id), false, `döngü: ${id}`);
    visiting.add(id);
    for (const dep of questDefinition(id)?.requires?.quests ?? []) visit(dep);
    visiting.delete(id);
    done.add(id);
  }
  for (const id of QUEST_IDS) visit(id);
});

test('teklif akışı: konuşma görev başlatmaz, kabul başlatır', () => {
  const { state, quests } = setup();
  const offers = quests.availableFor('bulent-kaya');
  assert.ok(offers.some((entry) => entry.id === 'a1-dolabin-izi'), 'hocanın teklifi yok');
  assert.equal(state.quests['a1-dolabin-izi'], undefined, 'görev kendiliğinden başlamamalı');

  assert.ok(quests.offer('a1-dolabin-izi'));
  assert.equal(state.quests['a1-dolabin-izi'].status, 'offered');
  assert.equal(quests.accept('a1-dolabin-izi'), true);
  assert.equal(state.quests['a1-dolabin-izi'].status, 'active');
  assert.equal(quests.currentStep('a1-dolabin-izi').target, 'l1-teacher');
});

test('reddetme: görev declined olur, aynı gün yeniden teklif edilmez', () => {
  const { state, quests } = setup();
  quests.offer('a1-dolabin-izi');
  assert.equal(quests.decline('a1-dolabin-izi'), true);
  assert.equal(state.quests['a1-dolabin-izi'].status, 'declined');
  assert.equal(quests.isAvailable('a1-dolabin-izi'), false, 'aynı gün yeniden teklif edilmemeli');
  state.day += 1;
  assert.equal(quests.isAvailable('a1-dolabin-izi'), true, 'ertesi gün yeniden teklif edilebilmeli');
});

test('adımlar dünya olaylarıyla ilerler, ödül tek kez verilir', () => {
  const { state, quests, changes } = setup();
  const startMoney = money(state);
  quests.offer('a1-dolabin-izi');
  quests.accept('a1-dolabin-izi');

  // Yanlış olay adımı ilerletmez.
  quests.notify({ kind: 'talk', target: 'sefa' });
  assert.equal(state.quests['a1-dolabin-izi'].step, 0);

  quests.notify({ kind: 'interact', target: 'l1-teacher' });
  assert.equal(state.quests['a1-dolabin-izi'].step, 1);

  const result = quests.notify({ kind: 'talk', target: 'bulent-kaya' });
  assert.deepEqual(result.completed, ['a1-dolabin-izi']);
  assert.equal(state.quests['a1-dolabin-izi'].status, 'completed');
  assert.equal(money(state), startMoney + 150, 'para ödülü verilmedi');
  assert.equal(trustOf(state, 'bulent-kaya'), 10);
  assert.equal(state.flags.dolapIncendi, true);

  // Ödül tekrarı yok.
  quests.notify({ kind: 'talk', target: 'bulent-kaya' });
  assert.equal(money(state), startMoney + 150, 'ödül iki kez verildi');
  assert.equal(state.quests['a1-dolabin-izi'].status, 'completed');
  assert.ok(changes.some((change) => change.kind === 'progress'));
});

test('ön koşullar: eşya, para ve güven olmadan görev açılmaz', () => {
  const { state, quests } = setup({ cash: 0 });
  state.quests['a1-dolabin-izi'] = { status: 'completed', step: 2, startedDay: 1, doneSteps: [] };
  // a2: ingiliz anahtarı yok → açılmaz
  assert.equal(quests.isAvailable('a2-vana'), false);
  addItem(state, 'ingiliz-anahtari');
  assert.equal(quests.isAvailable('a2-vana'), true);

  // b2: hasan güveni 20 istiyor
  assert.equal(quests.isAvailable('b2-hasanin-adimlari'), false);
  state.relationships.hasan = { trust: 20, respect: 0 };
  assert.equal(quests.isAvailable('b2-hasanin-adimlari'), true);
});

test('saat kilidi: gece görevi gündüz açılmaz', () => {
  const day = setup({ minutes: 12 * 60 });
  day.state.quests['a5-kaydi-coz'] = { status: 'completed', step: 2, startedDay: 1, doneSteps: [] };
  assert.equal(day.quests.isAvailable('g1-cati-kapagi'), false, 'gündüz gece görevi açılmamalı');
  const night = setup({ minutes: 3 * 60 });
  night.state.quests['a5-kaydi-coz'] = { status: 'completed', step: 2, startedDay: 1, doneSteps: [] };
  assert.equal(night.quests.isAvailable('g1-cati-kapagi'), true, 'gece görevi gece açılmalı');
});

test('günlük görev: tamamlanınca ertesi gün tazelenir', () => {
  const { state, quests } = setup({ minutes: 7 * 60 });
  quests.offer('c1-sicak-su');
  quests.accept('c1-sicak-su');
  quests.notify({ kind: 'visit', target: 'l1-wet-a' });
  assert.equal(state.quests['c1-sicak-su'].status, 'completed');
  assert.equal(quests.isAvailable('c1-sicak-su'), false, 'aynı gün tekrar açılmamalı');
  state.day += 1;
  assert.equal(quests.isAvailable('c1-sicak-su'), true, 'ertesi gün açılmalı');
  quests.offer('c1-sicak-su');
  quests.accept('c1-sicak-su');
  assert.equal(state.quests['c1-sicak-su'].step, 0, 'adımlar sıfırlanmalı');
});

test('liste: durumlar ve ilerleme raporlanır', () => {
  const { quests } = setup();
  quests.offer('b1-nobet-listesi');
  quests.accept('b1-nobet-listesi');
  quests.notify({ kind: 'talk', target: 'ali' });
  const entry = quests.list().find((quest) => quest.id === 'b1-nobet-listesi');
  assert.equal(entry.status, 'active');
  assert.equal(entry.step, 1);
  assert.equal(entry.total, 2);
  assert.ok(quests.active().length >= 1);
  assert.ok(quests.list().some((quest) => quest.status === 'locked'), 'kilitli görevler listelenmeli');
});

test('veren eşlemesi: her teklif edilebilir NPC tanımlı', () => {
  for (const npcId of NPCS) {
    assert.ok(questsByGiver(npcId).length > 0, `${npcId}: görev yok`);
  }
  assert.ok(NPCS.includes('bulent-kaya'));
  assert.ok(NPCS.includes('sinem-kurutman'));
});

test('ödül: para dışı ödüller (eşya/bayrak/itibar) da yazılır', () => {
  const { state, quests } = setup({ minutes: 20 * 60 });
  quests.offer('c1-sicak-su');
  quests.accept('c1-sicak-su');
  quests.notify({ kind: 'visit', target: 'l1-wet-a' });
  assert.equal(state.stats.questsCompleted, 1);
  assert.ok(trustOf(state, 'omer') > 0, 'sosyal ödül yazılmadı');

  const { state: s2, quests: q2 } = setup({ minutes: 20 * 60 });
  addMoney(s2, 1000);
  s2.quests['a5-kaydi-coz'] = { status: 'completed', step: 2, startedDay: 1, doneSteps: [] };
  q2.offer('b4-kemalin-sirri');
  q2.accept('b4-kemalin-sirri');
  q2.notify({ kind: 'talk', target: 'kemal' });
  q2.notify({ kind: 'interact', target: 'level-2-stair-main' });
  assert.equal(s2.inventory['telsiz-gunlugu'], 1, 'eşya ödülü envantere girmedi');
  assert.equal(s2.flags.kemalKorundu, true);
});
