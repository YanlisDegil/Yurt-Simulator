/**
 * GÖREV GÜNLÜĞÜ ARAYÜZÜ (r20 · Aşama 2) — mini DOM taklidiyle.
 *
 * Tarayıcı yok: `tests/support/dom-stub.mjs` kullanılır. Sınanan şey veri →
 * görünüm eşlemesi ve kullanıcı eylemlerinin doğru kancaya gitmesi; CSS/düzen
 * doğrulanmaz (bkz. docs/testing.md).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDocument, mountFixture } from '../support/dom-stub.mjs';
import { createJournal } from '../../src/ui/journal.js';
import { createQuestSystem } from '../../src/game/quests.js';
import { addItem, createGameState } from '../../src/game/state.js';

function setup() {
  const state = createGameState({ npcIds: ['bulent-kaya', 'ali'] });
  const quests = createQuestSystem({ state, clockMinutes: () => 20 * 60 });
  const events = [];
  const document = createDocument();
  globalThis.document = document;
  mountFixture(document, [
    {
      tag: 'section',
      id: 'journal',
      children: [
        {
          tag: 'div',
          className: 'journal-card',
          children: [
            { tag: 'span', id: 'journal-money' },
            { tag: 'button', attrs: { 'data-journal-close': '' } },
            { tag: 'div', id: 'journal-list' },
            { tag: 'button', attrs: { 'data-journal-tab': '' }, dataset: { journalTab: 'active' } },
            { tag: 'button', attrs: { 'data-journal-tab': '' }, dataset: { journalTab: 'available' } },
            { tag: 'button', attrs: { 'data-journal-tab': '' }, dataset: { journalTab: 'done' } },
            { tag: 'button', attrs: { 'data-journal-tab': '' }, dataset: { journalTab: 'bag' } }
          ]
        }
      ]
    },
    {
      tag: 'section',
      id: 'quest-offer',
      children: [
        {
          tag: 'div',
          children: [
            { tag: 'strong', attrs: { 'data-offer-title': '' } },
            { tag: 'span', attrs: { 'data-offer-type': '' } },
            { tag: 'p', attrs: { 'data-offer-brief': '' } },
            { tag: 'ol', attrs: { 'data-offer-steps': '' } },
            { tag: 'button', attrs: { 'data-offer-accept': '' } },
            { tag: 'button', attrs: { 'data-offer-decline': '' } }
          ]
        }
      ]
    }
  ]);

  const journal = createJournal({
    root: document.getElementById('journal'),
    offerRoot: document.getElementById('quest-offer'),
    quests,
    state,
    onAccept: (id) => events.push(['accept', id]),
    onDecline: (id) => events.push(['decline', id]),
    onOpen: () => events.push(['open']),
    onClose: () => events.push(['close'])
  });

  return { state, quests, journal, events, document };
}

function click(document, selector) {
  const el = document.querySelector(selector);
  assert.ok(el, `${selector} yok`);
  el.listeners.get('click')?.forEach((fn) => fn({ preventDefault() {}, target: el }));
}

test('günlük açılır/kapanır, para yazar, boş liste mesajı gösterir', () => {
  const { journal, events, document } = setup();
  assert.equal(journal.isOpen, false);
  assert.equal(journal.openJournal(), true);
  assert.equal(journal.isOpen, true);
  assert.ok(events.some(([kind]) => kind === 'open'));
  assert.equal(document.getElementById('journal-money').textContent, '120 ₺');

  const list = document.getElementById('journal-list');
  assert.equal(list.children.length, 1, 'boş durumda tek mesaj olmalı');
  assert.match(list.children[0].textContent, /aktif görev yok/i);

  journal.close();
  assert.equal(journal.isOpen, false);
  assert.ok(events.some(([kind]) => kind === 'close'));
});

test('görev listesi: aktif görev adı, ilerleme ve ipucu çizilir', () => {
  const { journal, quests, document } = setup();
  quests.offer('a1-dolabin-izi');
  quests.accept('a1-dolabin-izi');
  quests.notify({ kind: 'interact', target: 'l1-teacher' });
  journal.openJournal('active');
  const list = document.getElementById('journal-list');
  const entry = list.children[0];
  assert.match(entry.textContent, /Dolabın izi/);
  assert.match(entry.textContent, /1\/2/);
  assert.match(entry.textContent, /Hocaya ne bulduğunu anlat/);
});

test('sekmeler: teklifler, bitti ve çanta ayrı listeler', () => {
  const { journal, quests, state, document } = setup();
  quests.offer('b1-nobet-listesi');
  quests.accept('b1-nobet-listesi');
  quests.notify({ kind: 'talk', target: 'ali' });
  quests.notify({ kind: 'visit', target: 'l1-room-102' });

  journal.setTab('done');
  const done = document.getElementById('journal-list');
  assert.match(done.children[0].textContent, /Nöbet listesi/);

  addItem(state, 'simit', 2);
  addItem(state, 'el-feneri', 1);
  journal.setTab('bag');
  const bag = document.getElementById('journal-list');
  const text = Array.from(bag.children).map((child) => child.textContent).join(' | ');
  assert.match(text, /Simit × 2/);
  assert.match(text, /El feneri × 1/);
  assert.match(text, /Satış değeri/);
});

test('teklif paneli: başlık, adımlar; kabul/reddet doğru kancaya gider', () => {
  const { journal, quests, events, document } = setup();
  quests.offer('a1-dolabin-izi');
  assert.equal(journal.showOffer('a1-dolabin-izi'), true);
  assert.equal(journal.currentOffer(), 'a1-dolabin-izi');

  const offerRoot = document.getElementById('quest-offer');
  assert.equal(offerRoot.hidden, false);
  assert.match(document.querySelector('[data-offer-title]').textContent, /Dolabın izi/);
  assert.match(document.querySelector('[data-offer-type]').textContent, /Ana görev/);
  assert.equal(document.querySelector('[data-offer-steps]').children.length, 2);

  click(document, '[data-offer-accept]');
  assert.deepEqual(events.filter(([kind]) => kind === 'accept'), [['accept', 'a1-dolabin-izi']]);
  assert.equal(offerRoot.hidden, true, 'kabulden sonra panel kapanmalı');
  assert.equal(journal.currentOffer(), null);
});

test('teklif reddi: durum declined, panel kapanır', () => {
  const { journal, quests, events, state, document } = setup();
  quests.offer('a1-dolabin-izi');
  journal.showOffer('a1-dolabin-izi');
  click(document, '[data-offer-decline]');
  assert.deepEqual(events.filter(([kind]) => kind === 'decline'), [['decline', 'a1-dolabin-izi']]);
  assert.equal(state.quests['a1-dolabin-izi'].status, 'offered', 'durum arayüzde değişmez');
  assert.equal(document.getElementById('quest-offer').hidden, true);
});

test('bilinmeyen görev teklifi gösterilmez', () => {
  const { journal } = setup();
  assert.equal(journal.showOffer('yok-boyle-gorev'), false);
  assert.equal(journal.currentOffer(), null);
});

test('DOM yoksa günlük sessizce çalışır (çökme yok)', () => {
  const state = createGameState({ npcIds: [] });
  const quests = createQuestSystem({ state, clockMinutes: () => 0 });
  const journal = createJournal({ root: null, offerRoot: null, quests, state });
  assert.equal(journal.openJournal(), false);
  assert.equal(journal.showOffer('a1-dolabin-izi'), false);
  journal.render();
  journal.refreshMoney();
  journal.dispose();
});
