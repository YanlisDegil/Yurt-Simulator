import test from 'node:test';
import assert from 'node:assert/strict';

import { createDocument, mountFixture } from '../support/dom-stub.mjs';
import { createDialogueUi } from '../../src/ui/dialogue.js';
import { resolveDialogueNode } from '../../src/world/npc-spec.js';

// Tarayıcı yok: `document` yerine tests/support/dom-stub.mjs kullanılır.
// Bu test daktilo, seçenek düğmeleri, tuş yolları ve dispose davranışını sınar;
// CSS/düzen/gerçek dokunma doğrulanmaz (bkz. docs/testing.md M-10…M-13).

function setup({ onOpen, onClose, onChoice } = {}) {
  const document = createDocument();
  globalThis.document = document;
  mountFixture(document, [
    {
      tag: 'section',
      id: 'dialogue',
      attrs: { 'data-dialogue': '' },
      children: [
        { tag: 'div', className: 'dialogue-card', children: [
          { tag: 'span', attrs: { 'data-dialogue-name': '' } },
          { tag: 'span', attrs: { 'data-dialogue-role': '' } },
          { tag: 'button', attrs: { 'data-dialogue-close': '' } },
          { tag: 'p', attrs: { 'data-dialogue-text': '' } },
          { tag: 'div', attrs: { 'data-dialogue-choices': '' } }
        ] }
      ]
    }
  ]);
  const root = document.getElementById('dialogue');
  const ui = createDialogueUi({
    root,
    onOpen: onOpen || (() => {}),
    onClose: onClose || (() => {}),
    onChoice: onChoice || (() => {})
  });
  return { document, root, ui };
}

const node = resolveDialogueNode('sefa', 'start', { clock: 20 * 60 + 5 });

test('diyalog: açılır, ad/rol yazar, daktilo biter ve seçenekler çizilir', () => {
  const opened = [];
  const { root, ui } = setup({ onOpen: () => opened.push('open') });
  assert.equal(ui.isOpen, false);
  ui.open(node, { role: 'Kantinci · 20:05' });
  assert.equal(ui.isOpen, true);
  assert.equal(opened.length, 1);
  assert.equal(root.querySelector('[data-dialogue-name]').textContent, 'Sefa');
  assert.equal(root.querySelector('[data-dialogue-role]').textContent, 'Kantinci · 20:05');
  assert.equal(ui.isTyping, true);
  assert.equal(root.querySelector('[data-dialogue-choices]').children.length, 0, 'yazarken seçenek yok');

  // Daktilo: 0,018 s/karakter → 4 saniyede tamamlanır
  for (let i = 0; i < 100; i += 1) ui.update(0.05);
  assert.equal(ui.isTyping, false);
  const text = root.querySelector('[data-dialogue-text]').textContent;
  assert.equal(text, node.text);
  const buttons = root.querySelector('[data-dialogue-choices]').children;
  assert.equal(buttons.length, node.choices.length);
  assert.deepEqual(buttons.map((button) => button.dataset.choice), node.choices.map((choice) => choice.key));
  assert.equal(buttons[0].tagName, 'BUTTON', 'gerçek düğme olmalı (dokunmatik)');
  // Seçenekler varken kapatma düğmesi gizlenir (Esc yine çalışır).
  assert.equal(root.querySelector('[data-dialogue-close]').hidden, true);
});

test('diyalog: tuş 1 seçimi tetikler, Enter yazmayı atlar, Esc kapatır', () => {
  const choices = [];
  const closed = [];
  const { document, root, ui } = setup({
    onChoice: (choice) => choices.push(choice.key),
    onClose: () => closed.push('close')
  });
  ui.open(node, { role: 'Kantinci' });

  // Enter: daktiloyu bitirir, seçim yapmaz
  document.dispatch('keydown', { key: 'Enter' });
  assert.equal(ui.isTyping, false);
  assert.equal(choices.length, 0);

  // '1' seçimi
  document.dispatch('keydown', { key: '1' });
  assert.deepEqual(choices, ['1']);

  // Esc kapatır ve dinleyici kaldırılır
  document.dispatch('keydown', { key: 'Escape' });
  assert.equal(ui.isOpen, false);
  assert.equal(closed.length, 1);
  assert.equal(root.querySelector('[data-dialogue-text]').textContent, '');
  document.dispatch('keydown', { key: '1' });
  assert.deepEqual(choices, ['1'], 'kapalıyken tuş seçim yapmamalı');
});

test('diyalog: seçenek düğmesine tıklama onChoice çağırır, setNode yeni düğüm açar', () => {
  const chosen = [];
  const { root, ui } = setup({ onChoice: (choice) => chosen.push(choice) });
  ui.open(node, { role: 'Kantinci' });
  ui.update(10);
  const first = root.querySelector('[data-dialogue-choices]').children[0];
  first.click();
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].key, node.choices[0].key);

  const satis = resolveDialogueNode('sefa', 'satis', { clock: 20 * 60 + 5 });
  ui.setNode(satis);
  assert.equal(ui.isTyping, true);
  assert.equal(root.querySelector('[data-dialogue-name]').textContent, 'Sefa');
  assert.equal(root.querySelector('[data-dialogue-text]').textContent, '', 'yeni düğümde metin sıfırlanmalı');
  ui.update(10);
  assert.equal(root.querySelector('[data-dialogue-text]').textContent, satis.text);
});

test('diyalog: close düğmesi ve dispose kök dinleyicisini kaldırır', () => {
  const closed = [];
  const { document, root, ui } = setup({ onClose: () => closed.push('close') });
  ui.open(node, { role: 'Kantinci' });
  root.querySelector('[data-dialogue-close]').click();
  assert.equal(ui.isOpen, false);
  assert.equal(closed.length, 1);

  // Yeniden aç → kapat dinleyicisi hâlâ tek (çift kapanma yok)
  ui.open(node, { role: 'Kantinci' });
  root.querySelector('[data-dialogue-close]').click();
  assert.equal(closed.length, 2);

  // dispose: açık paneli kapatır, kök düğme dinleyicisini söker
  ui.open(node, { role: 'Kantinci' });
  ui.dispose();
  assert.equal(ui.isOpen, false);
  const before = closed.length;
  root.querySelector('[data-dialogue-close]').click();
  assert.equal(closed.length, before, 'dispose sonrası kök dinleyicisi sökülmemiş');
  assert.equal(document.listeners.get('keydown')?.size ?? 0, 0, 'keydown dinleyicisi kaldı');
});

test('diyalog: kök yoksa sessizce no-op (sahne yok)', () => {
  const ui = createDialogueUi({ root: null });
  ui.open(node);
  ui.update(1);
  ui.setNode(node);
  ui.dispose();
  assert.equal(ui.isOpen, false);
});

test('HUD saat alanı: metin, faz etiketi ve etüt vurgusu', async () => {
  const { createHud } = await import('../../src/ui/hud.js');
  const document = createDocument();
  globalThis.document = document;
  mountFixture(document, [
    { id: 'hud-floor' },
    { id: 'hud-room' },
    { id: 'hud-hint' },
    { id: 'toast' },
    { id: 'hud-fps' },
    { id: 'hud-clock-time' },
    { id: 'hud-clock-phase' },
    { id: 'debug-panel' }
  ]);
  const hud = createHud();
  const { createGameClock } = await import('../../src/game/clock.js');
  const clock = createGameClock({ startMinutes: 18 * 60 + 40, scale: 1 });

  hud.setClock(clock.snapshot());
  const timeEl = document.getElementById('hud-clock-time');
  const phaseEl = document.getElementById('hud-clock-phase');
  assert.equal(timeEl.textContent, '18:40');
  assert.equal(phaseEl.textContent, 'Serbest zaman');
  assert.equal(phaseEl.classList.contains('is-study'), false);

  clock.advanceGameMinutes(20); // 19:00 → birinci etüt
  hud.setClock(clock.snapshot());
  assert.equal(timeEl.textContent, '19:00');
  assert.equal(phaseEl.textContent, 'Birinci etüt');
  assert.equal(phaseEl.classList.contains('is-study'), true);

  clock.advanceGameMinutes(75); // 20:15 → ikinci etüt
  hud.setClock(clock.snapshot());
  assert.equal(phaseEl.textContent, 'İkinci etüt');
  assert.equal(phaseEl.classList.contains('is-study'), true);

  clock.advanceGameMinutes(75); // 21:30 → akşam
  hud.setClock(clock.snapshot());
  assert.equal(phaseEl.textContent, 'Akşam serbest');
  assert.equal(phaseEl.classList.contains('is-study'), false);

  hud.setClock(null); // boş anlık görüntü çökertmemeli
  assert.equal(timeEl.textContent, '21:30');
});
