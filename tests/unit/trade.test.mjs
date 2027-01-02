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
  bargainFloor,
  bargainTurn,
  basePrice,
  buy,
  createBargain,
  menuFor,
  priceFor,
  shopFor,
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

/* ------------------------------------------------- r22: pazarlık ve tezgâh */

test('pazarlık tabanı: liste fiyatının altında, güven arttıkça düşer', () => {
  const poor = stateWith(500, 0);
  const friendly = stateWith(500, 100);
  const list = priceFor('ingiliz-anahtari', { state: poor, vendor: 'sefa', minutes: 12 * 60 });
  const lowFloor = bargainFloor('ingiliz-anahtari', { state: poor, vendor: 'sefa', minutes: 12 * 60 });
  const highFloor = bargainFloor('ingiliz-anahtari', { state: friendly, vendor: 'sefa', minutes: 12 * 60 });
  assert.ok(lowFloor < list, 'taban liste fiyatından düşük değil');
  assert.ok(lowFloor >= 1);
  assert.ok(highFloor < lowFloor, 'güven artınca taban düşmüyor');
  assert.equal(bargainFloor('yok', { state: poor, vendor: 'sefa' }), null);
});

test('pazarlık: deterministik — yumuşak satıcı tabanın altına inmez', () => {
  const state = stateWith(500, 40);
  const session = createBargain({ itemId: 'el-feneri', state, vendor: 'sefa', minutes: 12 * 60 });
  const soft = () => 0.01; // her ısrar başarılı
  const first = bargainTurn(session, 'push', { state, minutes: 12 * 60, random: soft });
  assert.equal(first.ok, true);
  assert.ok(first.price < session.asked);
  assert.ok(first.price >= session.floor, 'tabanın altına indi');
  const second = bargainTurn(session, 'push', { state, minutes: 12 * 60, random: soft });
  assert.ok(second.price >= session.floor);
  // Israr güveni artırır (pazarlık muhabbeti), ısrar bitince oturum kapanır.
  assert.equal(state.relationships.sefa.trust, 40 + 2);
});

test('pazarlık: başarısız ısrar fiyatı artırır ve güveni düşürür', () => {
  const state = stateWith(500, 10);
  const session = createBargain({ itemId: 'el-feneri', state, vendor: 'sefa', minutes: 12 * 60 });
  const hard = () => 0.99; // ısrar tutmaz
  const before = session.current;
  const turn = bargainTurn(session, 'push', { state, minutes: 12 * 60, random: hard });
  assert.equal(turn.ok, false);
  assert.ok(turn.price > before, 'başarısız ısrar fiyatı artırmadı');
  assert.equal(state.relationships.sefa.trust, 9);
});

test('pazarlık: kendi fiyatını söyleme — taban üstü kabul, altı karşı teklif', () => {
  const state = stateWith(500, 40);
  const session = createBargain({ itemId: 'ingiliz-anahtari', state, vendor: 'sefa', minutes: 12 * 60 });
  const low = bargainTurn(session, 'offer', { state, minutes: 12 * 60, offer: 1 });
  assert.equal(low.ok, false);
  assert.equal(low.reason, 'karşı teklif');
  assert.ok(session.current >= session.floor);
  const accepted = bargainTurn(session, 'offer', { state, minutes: 12 * 60, offer: session.floor });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.accepted, true);
  assert.equal(session.state, 'settled');
});

test('pazarlık: iki tekliften sonra satıcı kararını verir', () => {
  const state = stateWith(500, 0);
  const session = createBargain({ itemId: 'ingiliz-anahtari', state, vendor: 'sefa', minutes: 12 * 60 });
  bargainTurn(session, 'offer', { state, minutes: 12 * 60, offer: 1 });
  const second = bargainTurn(session, 'offer', { state, minutes: 12 * 60, offer: 2 });
  assert.equal(second.reason, 'teklif hakkı bitti');
  assert.equal(session.state, 'settled');
});

test('tezgâh görünümü: menü, taban fiyat, satılabilirler, cüzdan ve güven', () => {
  const state = stateWith(180, 60);
  state.inventory = { pil: 2 };
  const view = shopFor('sefa', { state, minutes: 12 * 60 });
  assert.ok(view.items.length >= 3);
  for (const item of view.items) {
    assert.ok(item.price >= 1);
    assert.ok(item.floor >= 1 && item.floor <= item.price);
    assert.ok(item.note !== undefined);
  }
  assert.deepEqual(view.sellables.map((entry) => entry.id), ['pil']);
  assert.equal(view.money, 180);
  assert.equal(view.trust, 60);
  assert.equal(shopFor('bilinmeyen', { state, minutes: 0 }).items.length, 0);
});
