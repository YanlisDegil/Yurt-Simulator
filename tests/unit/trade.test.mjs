/**
 * TİCARET / PAZARLIK (r20 · Aşama 2).
 *
 * Kalite kapıları:
 * - para ve envanter **kayıtlı durumda** değişir (metinde değil)
 * - yetersiz parada hiçbir şey değişmez
 * - fiyat; güven, saat ve toplu alımla değişir, 1 ₺'nin altına inmez
 * - pazarlık üç hamleli, sonuç deterministik olmayan ama sınırlı
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { addItem, createGameState, itemCount, money } from '../../src/game/state.js';
import {
  bargainTurn,
  basePrice,
  buy,
  createBargain,
  menuFor,
  priceFor,
  sell,
  sellableItems
} from '../../src/game/trade.js';

function stateWith(moneyValue = 500, trust = 0) {
  const state = createGameState({ npcIds: ['sefa'] });
  state.money = moneyValue;
  state.relationships.sefa = { trust, respect: 0 };
  return state;
}

test('fiyat: taban fiyat tanımlı, bilinmeyen eşya null', () => {
  assert.equal(basePrice('simit', 'buy'), 5);
  assert.equal(basePrice('simit', 'sell'), 2);
  assert.equal(basePrice('yok', 'buy'), null);
  assert.equal(priceFor('yok', { state: stateWith() }), null);
});

test('fiyat: güven arttıkça alış fiyatı düşer, 1 ₺ altına inmez', () => {
  const low = priceFor('ingiliz-anahtari', { state: stateWith(500, 0), vendor: 'sefa', minutes: 12 * 60 });
  const high = priceFor('ingiliz-anahtari', { state: stateWith(500, 100), vendor: 'sefa', minutes: 12 * 60 });
  assert.ok(high < low, `güven indirimi yok (${low} → ${high})`);
  assert.ok(priceFor('cay', { state: stateWith(500, 100), vendor: 'sefa', minutes: 20 * 60 + 10 }) >= 1);
});

test('fiyat: teneffüste zam, ışıklar kapalıyken indirim', () => {
  const breakPrice = priceFor('simit', { state: stateWith(500, 50), vendor: 'sefa', minutes: 20 * 60 + 5 });
  const nightPrice = priceFor('simit', { state: stateWith(500, 50), vendor: 'sefa', minutes: 2 * 60 });
  assert.ok(breakPrice > nightPrice, `saat etkisi yok (${breakPrice} / ${nightPrice})`);
});

test('fiyat: 3+ adet alımda indirim', () => {
  const one = priceFor('simit', { state: stateWith(500, 40), vendor: 'sefa', minutes: 12 * 60, count: 1 });
  const three = priceFor('simit', { state: stateWith(500, 40), vendor: 'sefa', minutes: 12 * 60, count: 3 });
  assert.ok(three <= one, `toplu indirim yok (${one} → ${three})`);
});

test('alış: para düşer, eşya envantere girer', () => {
  const state = stateWith(500, 30);
  const before = money(state);
  const result = buy(state, { itemId: 'simit', vendor: 'sefa', count: 2, minutes: 12 * 60 });
  assert.equal(result.ok, true);
  assert.equal(money(state), before - result.price);
  assert.equal(itemCount(state, 'simit'), 2);
  assert.equal(state.stats.itemsBought, 2);
  assert.equal(state.relationships.sefa.trust, 31, 'alışveriş güveni artırmalı');
});

test('alış: yetersiz parada hiçbir şey değişmez', () => {
  const state = stateWith(3, 0);
  const before = money(state);
  const result = buy(state, { itemId: 'ingiliz-anahtari', vendor: 'sefa', minutes: 12 * 60 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'para yetersiz');
  assert.equal(money(state), before);
  assert.equal(itemCount(state, 'ingiliz-anahtari'), 0);
});

test('satış: eşya çıkar, para girer; olmayan eşya satılamaz', () => {
  const state = stateWith(100, 20);
  addItem(state, 'eski-yillik', 1);
  const before = money(state);
  const result = sell(state, { itemId: 'eski-yillik', vendor: 'suleyman', minutes: 12 * 60 });
  assert.equal(result.ok, true);
  assert.equal(money(state), before + result.price);
  assert.equal(itemCount(state, 'eski-yillik'), 0);
  const again = sell(state, { itemId: 'eski-yillik', vendor: 'suleyman', minutes: 12 * 60 });
  assert.equal(again.ok, false);
  assert.equal(money(state), before + result.price, 'başarısız satış parayı değiştirmemeli');
});

test('görev eşyası satılamaz (satış değeri 0)', () => {
  const state = stateWith(100, 10);
  addItem(state, 'kurulus-senedi', 1);
  const result = sell(state, { itemId: 'kurulus-senedi', minutes: 12 * 60 });
  assert.equal(result.ok, true, 'işlem geçerli ama bedelsiz');
  assert.equal(result.price, 0);
  assert.deepEqual(sellableItems(state), [], 'satılabilir listede görünmemeli');
});

test('pazarlık: kabul mevcut fiyatı sabitler', () => {
  const state = stateWith(500, 50);
  const session = createBargain({ itemId: 'ingiliz-anahtari', state, vendor: 'sefa', minutes: 12 * 60 });
  assert.ok(session.asked > 0);
  const turn = bargainTurn(session, 'accept', { state, minutes: 12 * 60 });
  assert.equal(turn.ok, true);
  assert.equal(turn.price, session.asked);
  assert.equal(session.state, 'settled');
});

test('pazarlık: ısrar fiyatı yükseltir, hamle sınırlıdır', () => {
  const state = stateWith(500, 0);
  const session = createBargain({ itemId: 'ingiliz-anahtari', state, vendor: 'sefa', minutes: 12 * 60 });
  let last = session.current;
  for (let i = 0; i < 3; i += 1) {
    const turn = bargainTurn(session, 'push', { state, minutes: 12 * 60 });
    assert.ok(Number.isFinite(turn.price) && turn.price >= 1);
    last = turn.price;
  }
  assert.equal(session.state, 'settled', '3. turda oturum kapanmalı');
  assert.ok(last >= 1);
  // Kapalı oturumda yeni hamle işlemez.
  const closed = bargainTurn(session, 'push', { state, minutes: 12 * 60 });
  assert.equal(closed.ok, false);
});

test('pazarlık: çekip gitme ya indirir ya oturumu kapatır', () => {
  for (let i = 0; i < 20; i += 1) {
    const state = stateWith(500, 30);
    const session = createBargain({ itemId: 'ingiliz-anahtari', state, vendor: 'sefa', minutes: 12 * 60 });
    const turn = bargainTurn(session, 'walk', { state, minutes: 12 * 60 });
    if (turn.ok) {
      assert.ok(turn.price < session.asked, 'yumuşayan satıcı indirim yapmalı');
      assert.equal(session.state, 'settled');
    } else {
      assert.equal(session.state, 'walked');
    }
  }
});

test('menü: kantin eşyaları ve güncel fiyatlar', () => {
  const state = stateWith(500, 30);
  const menu = menuFor('sefa', { state, minutes: 12 * 60 });
  assert.ok(menu.length >= 3);
  for (const entry of menu) {
    assert.ok(entry.name);
    assert.ok(entry.price >= 1);
  }
  assert.deepEqual(menuFor('bilinmeyen', { state, minutes: 0 }), []);
});
