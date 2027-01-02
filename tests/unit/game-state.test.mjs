/**
 * ORTAK OYUN DURUMU — para, envanter, ilişki, kayıt (r20 · Aşama 2).
 *
 * Kalite kapıları (tasarım belgesi Ek A.5):
 * - para negatife düşmez, envanter adetleri tutarlı
 * - kaydet → yükle → durum birebir (round-trip)
 * - bozuk/eksik kayıt çökmez, temiz durum üretir
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ITEM_DEFINITIONS,
  SAVE_KEY,
  SAVE_VERSION,
  START_MONEY,
  addItem,
  addMoney,
  canAfford,
  changeTrust,
  clearState,
  createGameState,
  deserializeState,
  hasItem,
  inventoryList,
  itemCount,
  loadState,
  removeItem,
  sanitizeState,
  saveState,
  serializeState,
  spend
} from '../../src/game/state.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    get size() {
      return map.size;
    }
  };
}

test('yeni durum: başlangıç parası, boş envanter, sürüm', () => {
  const state = createGameState({ npcIds: ['ali', 'sefa'] });
  assert.equal(state.money, START_MONEY);
  assert.equal(state.version, SAVE_VERSION);
  assert.deepEqual(state.inventory, {});
  assert.deepEqual(state.relationships.ali, { trust: 0, respect: 0 });
  assert.equal(state.day, 1);
});

test('para: ekleme, harcama, yetersizlikte değişmezlik', () => {
  const state = createGameState();
  addMoney(state, 300, 'test');
  assert.equal(state.money, START_MONEY + 300);
  assert.equal(canAfford(state, 400), true);
  assert.equal(spend(state, 400, 'test'), true);
  assert.equal(state.money, 20);
  assert.equal(spend(state, 50, 'test'), false, 'yetersiz para harcanmamalı');
  assert.equal(state.money, 20, 'başarısız harcama parayı değiştirmemeli');
  assert.equal(spend(state, -10), false, 'negatif tutar reddedilmeli');
  assert.equal(addMoney(state, -5), 20, 'negatif ekleme yok sayılmalı');
  assert.ok(state.money >= 0);
  assert.equal(state.stats.moneyEarned, 300);
  assert.equal(state.stats.moneySpent, 400);
});

test('envanter: ekleme, çıkarma, yoksa değişmezlik', () => {
  const state = createGameState();
  addItem(state, 'simit', 3);
  addItem(state, 'cay');
  assert.equal(itemCount(state, 'simit'), 3);
  assert.equal(hasItem(state, 'cay'), true);
  assert.equal(removeItem(state, 'simit', 2), true);
  assert.equal(itemCount(state, 'simit'), 1);
  assert.equal(removeItem(state, 'simit', 5), false, 'fazla çıkarma reddedilmeli');
  assert.equal(itemCount(state, 'simit'), 1);
  assert.equal(removeItem(state, 'simit', 1), true);
  assert.equal(hasItem(state, 'simit'), false);
  // Sıfırlanan eşya anahtarı silinir (kayıt şişmez).
  assert.equal('simit' in state.inventory, false);
  assert.equal(addItem(state, 'yok-boyle-esya', 2), 0, 'tanımsız eşya eklenmemeli');
  assert.equal(inventoryList(state)[0].id, 'cay');
});

test('ilişki: güven 0…100 aralığında kırpılır', () => {
  const state = createGameState({ npcIds: ['ali'] });
  assert.equal(changeTrust(state, 'ali', 30), 30);
  assert.equal(changeTrust(state, 'ali', -50), 0);
  assert.equal(changeTrust(state, 'ali', 500), 100);
  assert.equal(changeTrust(state, 'bilinmeyen', 10), 10, 'yeni NPC ilişkisi üretilir');
});

test('kayıt: round-trip birebir (para, envanter, görev, bayrak, ilişki)', () => {
  const state = createGameState({ npcIds: ['ali', 'sefa'] });
  addMoney(state, 500);
  spend(state, 120, 'fener');
  addItem(state, 'el-feneri');
  addItem(state, 'pil', 2);
  changeTrust(state, 'ali', 25);
  state.quests['a1-dolabin-izi'] = { status: 'active', step: 1, startedDay: 1, doneSteps: ['0:interact'] };
  state.flags.dolapIncendi = true;
  state.day = 3;

  const storage = memoryStorage();
  assert.equal(saveState(storage, state), true);
  const loaded = loadState(storage, { npcIds: ['ali', 'sefa'] });
  assert.ok(loaded);
  assert.equal(loaded.money, state.money);
  assert.deepEqual(loaded.inventory, state.inventory);
  assert.deepEqual(loaded.relationships, state.relationships);
  assert.deepEqual(loaded.quests, state.quests);
  assert.equal(loaded.flags.dolapIncendi, true);
  assert.equal(loaded.day, 3);
  assert.equal(loaded.stats.moneySpent, 120);
});

test('kayıt: bozuk JSON ve yabancı anahtar çökmez, null döner', () => {
  assert.equal(deserializeState('{bozuk'), null);
  assert.equal(deserializeState(''), null);
  assert.equal(deserializeState('null'), null);
  assert.equal(deserializeState(JSON.stringify({ key: 'baska-oyun', state: {} })), null);
  const storage = memoryStorage();
  assert.equal(loadState(storage), null);
  assert.equal(clearState(storage), true);
});

test('kayıt: ileri sürüm reddedilir, eski sürüm göç eder', () => {
  const future = JSON.stringify({ key: SAVE_KEY, version: SAVE_VERSION + 5, state: { money: 10 } });
  assert.equal(deserializeState(future), null);
  const old = JSON.stringify({ key: SAVE_KEY, version: 0, state: { money: 42, inventory: { simit: 2 } } });
  const migrated = deserializeState(old);
  assert.ok(migrated);
  assert.equal(migrated.money, 42);
  assert.equal(migrated.inventory.simit, 2);
});

test('temizleme: bozuk alanlar varsayılana döner', () => {
  const state = sanitizeState({
    money: -50,
    inventory: { simit: 2, 'yok-boyle-esya': 4, cay: -1 },
    relationships: { ali: { trust: 500, respect: -900 }, bozuk: 'x' },
    quests: { 'a1-dolabin-izi': { status: 'saçma', step: -3 } },
    flags: { x: 1 },
    log: [{ kind: 'money' }, 'bozuk', { yok: 1 }]
  });
  assert.equal(state.money, 0, 'negatif para 0’a çekilir');
  assert.deepEqual(Object.keys(state.inventory), ['simit']);
  assert.equal(state.relationships.ali.trust, 100);
  assert.equal(state.relationships.ali.respect, -50);
  assert.equal(state.relationships.bozuk, undefined);
  assert.equal(state.quests['a1-dolabin-izi'].status, 'active');
  assert.equal(state.quests['a1-dolabin-izi'].step, 0);
  assert.equal(state.flags.x, true);
  assert.equal(state.log.length, 1);
});

test('eşya tanımları: her satılabilir eşyanın alış fiyatı var', () => {
  for (const [id, def] of Object.entries(ITEM_DEFINITIONS)) {
    assert.ok(def.name, `${id}: ad yok`);
    assert.ok(Number.isFinite(def.buy) && Number.isFinite(def.sell), `${id}: fiyat yok`);
    // Buluntu eşyalar (alış 0) satılabilir; alınabilen eşyada satış alıştan ucuz.
    if (def.buy > 0) assert.ok(def.sell <= def.buy, `${id}: satış alıştan pahalı`);
  }
});

test('serileştirme: sürüm ve anahtar başlıkta taşınır', () => {
  const payload = JSON.parse(serializeState(createGameState()));
  assert.equal(payload.key, SAVE_KEY);
  assert.equal(payload.version, SAVE_VERSION);
  assert.ok(payload.savedAt > 0);
  assert.equal(payload.state.money, START_MONEY);
});
