/**
 * KANTİN PANELİ (r22) — mini DOM taklidiyle.
 *
 * Sınanan: menü çizimi, satın alma, satış sekmesi, pazarlık oturumu ve
 * pazarlıkta anlaşılan fiyatın satın alma kancasına **o fiyatla** gitmesi.
 * Pazarlık matematiği `tests/unit/trade.test.mjs` içinde ayrıca sınanır.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDocument, mountFixture } from '../support/dom-stub.mjs';
import { createShop } from '../../src/ui/shop.js';
import { createGameState, addItem } from '../../src/game/state.js';

/** Ağaçta veri özniteliğine göre düğüm arar (düğmeler satırın içinde yuvalı). */
function findByDataset(node, key) {
  if (!node) return null;
  if (node.dataset && Object.hasOwn(node.dataset, key)) return node;
  for (const child of node.children ?? []) {
    const found = findByDataset(child, key);
    if (found) return found;
  }
  return null;
}

function setup({ money = 200, trust = 40, random = () => 0.01 } = {}) {
  const document = createDocument();
  globalThis.document = document;
  mountFixture(document, [
    {
      tag: 'section',
      id: 'shop',
      children: [
        {
          tag: 'div',
          children: [
            { tag: 'strong', id: 'shop-title' },
            { tag: 'span', id: 'shop-money' },
            { tag: 'span', id: 'shop-trust' },
            { tag: 'button', attrs: { 'data-shop-close': '' } },
            { tag: 'div', id: 'shop-list' },
            { tag: 'div', id: 'shop-bargain', attrs: { hidden: '' } },
            { tag: 'p', id: 'shop-bargain-text' },
            { tag: 'input', id: 'shop-offer-input' },
            { tag: 'p', id: 'shop-hint' },
            { tag: 'button', attrs: { 'data-shop-tab': '' }, dataset: { shopTab: 'buy' } },
            { tag: 'button', attrs: { 'data-shop-tab': '' }, dataset: { shopTab: 'sell' } },
            { tag: 'button', attrs: { 'data-bargain': '' }, dataset: { bargain: 'push' } },
            { tag: 'button', attrs: { 'data-bargain': '' }, dataset: { bargain: 'walk' } },
            { tag: 'button', attrs: { 'data-bargain': '' }, dataset: { bargain: 'accept' } },
            { tag: 'button', attrs: { 'data-bargain': '' }, dataset: { bargain: 'offer' } },
            { tag: 'button', attrs: { 'data-bargain': '' }, dataset: { bargain: 'cancel' } }
          ]
        }
      ]
    }
  ]);

  const state = createGameState({ npcIds: ['sefa'] });
  state.money = money;
  state.relationships.sefa = { trust, respect: 0 };
  const events = [];
  const shop = createShop({
    root: document.getElementById('shop'),
    state,
    vendor: 'sefa',
    clockMinutes: () => 12 * 60,
    random,
    onBuy: (itemId, price) => {
      events.push(['buy', itemId, price]);
      if (state.money < price) return { ok: false, reason: 'para' };
      state.money -= price;
      addItem(state, itemId, 1);
      return { ok: true, price };
    },
    onSell: (itemId) => {
      events.push(['sell', itemId]);
      return { ok: true, price: 2 };
    },
    onOpen: () => events.push(['open']),
    onClose: () => events.push(['close'])
  });
  return { shop, state, events, document };
}

test('panel açılır, menü ve cüzdan çizilir', () => {
  const { shop, document } = setup();
  assert.equal(shop.isOpen, false);
  shop.open('sefa');
  assert.equal(shop.isOpen, true);
  assert.equal(document.getElementById('shop').hidden, false);
  const list = document.getElementById('shop-list');
  assert.ok(list.children.length >= 3, 'menü çizilmedi');
  assert.match(document.getElementById('shop-money').textContent, /200 ₺/);
  assert.match(document.getElementById('shop-trust').textContent, /Güven 40/);
  // İlk satır: ad + fiyat + iki düğme (Al / Pazarla)
  const first = list.children[0];
  assert.match(first.textContent, /Simit/);
  assert.match(first.textContent, /₺/);
});

test('satın alma: düğme doğru eşyayı ve fiyatı kancaya gönderir', () => {
  const { shop, document, events } = setup();
  shop.open('sefa');
  const list = document.getElementById('shop-list');
  const button = findByDataset(list.children[0], 'shopBuy');
  assert.ok(button, 'Al düğmesi yok');
  button.dispatch('click');
  const buy = events.find((event) => event[0] === 'buy');
  assert.ok(buy, 'satın alma kancası çağrılmadı');
  assert.equal(buy[1], 'simit');
  assert.ok(buy[2] >= 1);
});

test('satış sekmesi envanteri listeler', () => {
  const { shop, state, document, events } = setup();
  addItem(state, 'pil', 2);
  shop.open('sefa');
  shop.setTab('sell');
  assert.equal(shop.activeTab, 'sell');
  const list = document.getElementById('shop-list');
  assert.match(list.textContent, /Pil/);
  const button = findByDataset(list.children[0], 'shopSell');
  assert.ok(button, 'Sat düğmesi yok');
  button.dispatch('click');
  assert.deepEqual(events.find((event) => event[0] === 'sell'), ['sell', 'pil']);
});

test('pazarlık: ısrar indirir, kabul edilince anlaşılan fiyatla satın alınır', () => {
  // random = 0.01 → satıcı her ısrarda yumuşar.
  const { shop, document, events } = setup({ random: () => 0.01 });
  shop.open('sefa');
  const session = shop.startBargain('ingiliz-anahtari');
  assert.ok(session, 'pazarlık oturumu açılmadı');
  assert.equal(document.getElementById('shop-bargain').hidden, false);
  assert.match(document.getElementById('shop-bargain-text').textContent, /taban/);

  const before = session.current;
  shop.turn('push');
  assert.ok(session.current < before, 'ısrar fiyatı düşürmedi');
  const bargained = session.current;
  shop.turn('accept');
  const buy = events.find((event) => event[0] === 'buy');
  assert.ok(buy, 'pazarlık sonrası satın alma yok');
  assert.equal(buy[1], 'ingiliz-anahtari');
  assert.equal(buy[2], bargained, 'pazarlıkta anlaşılan fiyat kullanılmadı');
  assert.equal(shop.session, null, 'oturum kapanmadı');
});

test('pazarlık: kendi fiyatını söyleme tabanın altında karşı teklifle döner', () => {
  const { shop } = setup({ random: () => 0.01 });
  shop.open('sefa');
  const session = shop.startBargain('el-feneri');
  const result = shop.turn('offer', 1);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'karşı teklif');
  assert.ok(session.current >= session.floor, 'karşı teklif tabanın altına indi');
  assert.ok(session.current < session.asked || session.floor >= session.current);
});

test('pazarlık: tabanın üstündeki teklif kabul edilir', () => {
  const { shop, events } = setup({ random: () => 0.01 });
  shop.open('sefa');
  const session = shop.startBargain('pil');
  const result = shop.turn('offer', session.floor);
  assert.equal(result.ok, true);
  assert.equal(result.accepted, true);
  assert.equal(result.price, session.floor);
  assert.ok(events.some((event) => event[0] === 'buy' && event[1] === 'pil'));
});

test('kapatma: panel gizlenir ve güvenli kapanış bildirilir', () => {
  const { shop, document, events } = setup();
  shop.open('sefa');
  shop.close();
  assert.equal(shop.isOpen, false);
  assert.equal(document.getElementById('shop').hidden, true);
  assert.ok(events.some((event) => event[0] === 'close'));
});
