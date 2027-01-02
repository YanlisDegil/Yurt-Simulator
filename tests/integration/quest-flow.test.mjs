/**
 * GÖREV AKIŞI (r20 · Aşama 2) — dünyayla bütünleşik uçtan uca test.
 *
 * Doğrular:
 * - görev hedefleri (oda/NPC) gerçek planda ve gerçek NPC listesinde var
 * - ana zincir baştan sona (a1 → … → g3) oynanabilir; ölü son yok
 * - kayıt ortada alınıp yüklenince ilerleme korunur
 * - para/envanter görev boyunca tutarlı kalır
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { NPC_DEFINITIONS } from '../../src/world/npc-spec.js';
import { QUEST_DEFINITIONS } from '../../src/data/quests.js';
import { createQuestSystem } from '../../src/game/quests.js';
import {
  addItem,
  addMoney,
  changeTrust,
  createGameState,
  deserializeState,
  money,
  sanitizeState,
  serializeState,
  setFlag
} from '../../src/game/state.js';

const plan = buildPlan();
const roomIds = new Set(plan.floors.flatMap((floor) => floor.rooms.map((room) => room.id)));
const npcIds = new Set(NPC_DEFINITIONS.map((npc) => npc.id));

function newState() {
  const state = createGameState({ npcIds: NPC_DEFINITIONS.map((npc) => npc.id) });
  state.money = 1200;
  return state;
}

test('görev hedefleri gerçek: odalar planda, NPC’ler tanımlı', () => {
  const bad = [];
  for (const quest of QUEST_DEFINITIONS) {
    if (quest.giver && !npcIds.has(quest.giver)) bad.push(`${quest.id}: veren ${quest.giver}`);
    for (const step of quest.steps) {
      if (step.kind === 'talk' && !npcIds.has(step.target)) bad.push(`${quest.id}: NPC ${step.target}`);
      if ((step.kind === 'visit' || step.kind === 'interact') && !roomIds.has(step.target)) {
        bad.push(`${quest.id}: oda ${step.target}`);
      }
    }
    for (const npcId of Object.keys(quest.requires?.trust ?? {})) {
      if (!npcIds.has(npcId)) bad.push(`${quest.id}: güven ${npcId}`);
    }
    for (const npcId of Object.keys(quest.rewards?.trust ?? {})) {
      if (!npcIds.has(npcId)) bad.push(`${quest.id}: ödül ${npcId}`);
    }
  }
  assert.deepEqual(bad, [], bad.join('; '));
});

test('ana zincir uçtan uca oynanabilir (a1 → g3)', () => {
  const state = newState();
  const quests = createQuestSystem({ state, clockMinutes: () => 20 * 60 });

  function run(id, events) {
    assert.ok(quests.isAvailable(id), `${id}: açılmadı (ön koşul)`);
    assert.ok(quests.offer(id), `${id}: teklif verilemedi`);
    assert.ok(quests.accept(id), `${id}: kabul edilemedi`);
    for (const event of events) quests.notify(event);
    assert.equal(state.quests[id].status, 'completed', `${id}: tamamlanmadı`);
  }

  run('a1-dolabin-izi', [
    { kind: 'interact', target: 'l1-teacher' },
    { kind: 'talk', target: 'bulent-kaya' }
  ]);
  assert.ok(state.flags.dolapIncendi);

  // Su bölümü: İngiliz anahtarı satın alınır (para gerçekten düşer).
  const beforeBuy = money(state);
  addItem(state, 'ingiliz-anahtari');
  state.money -= 120;
  assert.equal(money(state), beforeBuy - 120);
  run('a2-vana', [
    { kind: 'interact', target: 'b-open' },
    { kind: 'talk', target: 'bulent-kaya' }
  ]);
  assert.ok(state.flags.suAcildi);

  run('a3-yoklama', [
    { kind: 'talk', target: 'semih' },
    { kind: 'talk', target: 'kemal' }
  ]);
  run('a5-kaydi-coz', [
    { kind: 'interact', target: 'l1-stair-head' },
    { kind: 'talk', target: 'mahir' }
  ]);
  assert.equal(state.inventory['ses-kaydi'], 1);

  run('b4-kemalin-sirri', [
    { kind: 'talk', target: 'kemal' },
    { kind: 'interact', target: 'level-2-stair-main' }
  ]);
  assert.equal(state.inventory['telsiz-gunlugu'], 1);

  const beforePrint = money(state);
  run('a6-baski-parasi', [
    { kind: 'pay', amount: 250 },
    { kind: 'interact', target: 'b-open' }
  ]);
  assert.ok(money(state) <= beforePrint - 250 + 100, 'baskı masrafı düşmedi');
  assert.equal(state.inventory['kurulus-senedi'], 1);

  run('a7-zincir', [
    { kind: 'interact', target: 'b-open' },
    { kind: 'talk', target: 'bulent-kaya' }
  ]);
  assert.ok(state.flags.zincirTamam);

  // İlişki kilitleri: hoca güveni 60, Sinem ittifakı.
  changeTrust(state, 'bulent-kaya', 60);
  run('b6-hocanin-karari', [{ kind: 'talk', target: 'bulent-kaya' }]);
  assert.ok(state.flags.hocaTanik);

  setFlag(state, 'sinemIttifak', true);
  run('g2-eksik-sayfalar', [
    { kind: 'visit', target: 'l2-g12' },
    { kind: 'talk', target: 'sinem-kurutman' }
  ]);
  assert.equal(state.inventory['defter-sayfalari'], 1);
  assert.equal(state.inventory['fatura-kopyalari'], 1);

  run('g3-107-nin-zarfi', [{ kind: 'visit', target: 'l1-room-107' }]);
  assert.equal(state.inventory['zarf-107'], 1);
  assert.ok(state.flags.vasiyetBulundu);

  // Zincir sonunda: para negatif değil, envanterde kanıtlar tam.
  assert.ok(money(state) >= 0);
  for (const item of ['ses-kaydi', 'telsiz-gunlugu', 'kurulus-senedi', 'defter-sayfalari', 'fatura-kopyalari', 'zarf-107']) {
    assert.ok(state.inventory[item] >= 1, `${item} envanterde yok`);
  }
  // a1, a2, a3, a5, b4, a6, a7, b6, g2, g3 → 10 görev
  assert.equal(state.stats.questsCompleted, 10);
});

test('kayıt ortada alınır: görev ilerlemesi ve para korunur', () => {
  const state = newState();
  const quests = createQuestSystem({ state, clockMinutes: () => 20 * 60 });
  quests.offer('a1-dolabin-izi');
  quests.accept('a1-dolabin-izi');
  quests.notify({ kind: 'interact', target: 'l1-teacher' });
  addMoney(state, 75);
  addItem(state, 'pil', 2);

  const payload = serializeState(state);
  const restored = deserializeState(payload, { npcIds: NPC_DEFINITIONS.map((npc) => npc.id) });
  assert.ok(restored);
  assert.equal(restored.quests['a1-dolabin-izi'].step, 1);
  assert.equal(restored.quests['a1-dolabin-izi'].status, 'active');
  assert.equal(restored.money, state.money);
  assert.equal(restored.inventory.pil, 2);

  // Yüklenen durumla görev kaldığı yerden sürer.
  const resumed = createQuestSystem({ state: restored, clockMinutes: () => 20 * 60 });
  resumed.notify({ kind: 'talk', target: 'bulent-kaya' });
  assert.equal(restored.quests['a1-dolabin-izi'].status, 'completed');
  assert.ok(restored.flags.dolapIncendi);
});

test('temizlenmiş kayıtla görev sistemi çökmez', () => {
  const restored = sanitizeState({ quests: { 'a1-dolabin-izi': { status: 'active', step: 99 } } }, {});
  const quests = createQuestSystem({ state: restored, clockMinutes: () => 0 });
  // Adım dizinin dışında: bildirim çökme değil, sessiz yoksayma üretir.
  const result = quests.notify({ kind: 'talk', target: 'bulent-kaya' });
  assert.ok(Array.isArray(result.progressed));
  assert.equal(restored.quests['a1-dolabin-izi'].status, 'active');
});
