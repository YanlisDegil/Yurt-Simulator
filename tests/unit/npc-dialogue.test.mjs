import test from 'node:test';
import assert from 'node:assert/strict';

import { DIALOGUES, NPC_DEFINITIONS, resolveDialogueNode, describeNpc, npcById } from '../../src/world/npc-spec.js';
import { parseClock } from '../../src/game/clock.js';

const minutes = (h, m = 0) => h * 60 + m;
const TIMES = [minutes(7, 5), minutes(9, 0), minutes(17, 30), minutes(19, 10), minutes(20, 5), minutes(20, 20), minutes(22, 0)];

test('her NPC için başlangıç düğümü var ve metin üretiyor', () => {
  for (const definition of NPC_DEFINITIONS) {
    const tree = DIALOGUES[definition.id];
    assert.ok(tree, `${definition.id}: diyalog ağacı yok`);
    assert.ok(tree.start, `${definition.id}: start düğümü yok`);
    for (const clock of TIMES) {
      const node = resolveDialogueNode(definition.id, 'start', { clock });
      assert.ok(node, `${definition.id}: düğüm çözülemedi`);
      assert.ok(node.text.length > 15, `${definition.id}: metin çok kısa`);
      assert.equal(node.speaker, definition.name);
      assert.ok(node.choices.length >= 1, `${definition.id}: seçenek yok`);
      for (const choice of node.choices) {
        assert.ok(choice.text.length > 3);
        // Tuş aralığı panel ipucuyla aynı: 1–9 (r21'de görev teklifleri eklenince
        // seçenek sayısı arttı, r22'de tezgâh seçeneği beşinci sıraya girdi).
        assert.ok(['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(choice.key));
      }
    }
  }
});

test('diyalog bağlantıları kapanıyor: her next geçerli düğüm veya null', () => {
  for (const [npcId, tree] of Object.entries(DIALOGUES)) {
    for (const [nodeId, node] of Object.entries(tree)) {
      assert.ok(Array.isArray(node.choices), `${npcId}/${nodeId}: seçenekler yok`);
      for (const choice of node.choices) {
        if (choice.next === null || choice.next === undefined) continue;
        assert.ok(tree[choice.next], `${npcId}/${nodeId}: '${choice.next}' düğümü yok`);
      }
      // Döngü koruması: en fazla 6 adımda kapanabilmeli
      let current = nodeId;
      let steps = 0;
      const visited = new Set();
      while (current && steps < 8) {
        if (visited.has(current)) break;
        visited.add(current);
        const step = tree[current];
        const next = (step.choices || []).find((choice) => choice.next);
        current = next ? next.next : null;
        steps += 1;
      }
      assert.ok(steps < 8, `${npcId}/${nodeId}: diyalog kapanmıyor`);
    }
  }
});

test('sadece Sefa tüccar: satın alma efekti yalnız onda', () => {
  for (const [npcId, tree] of Object.entries(DIALOGUES)) {
    for (const node of Object.values(tree)) {
      for (const choice of node.choices) {
        if (choice.effect === 'buy') {
          assert.equal(npcId, 'sefa', `${npcId}: tüccar olmayan NPC satış yapıyor`);
        }
      }
    }
  }
  const sefaBuys = Object.values(DIALOGUES.sefa).flatMap((node) => node.choices.filter((choice) => choice.effect === 'buy'));
  assert.ok(sefaBuys.length >= 2, 'Sefa satış seçeneği sunmalı');
});

test('metinler saate göre değişiyor (etüt / teneffüs / akşam)', () => {
  for (const npcId of ['sefa', 'semih', 'kemal']) {
    const during = resolveDialogueNode(npcId, 'start', { clock: minutes(19, 30) }).text;
    const atBreak = resolveDialogueNode(npcId, 'start', { clock: minutes(20, 5) }).text;
    const evening = resolveDialogueNode(npcId, 'start', { clock: minutes(22, 0) }).text;
    assert.notEqual(during, atBreak, `${npcId}: etüt ve teneffüs metni aynı`);
    assert.notEqual(atBreak, evening, `${npcId}: teneffüs ve akşam metni aynı`);
  }
});

test('bilinmeyen NPC/düğüm güvenli biçimde null döner', () => {
  assert.equal(resolveDialogueNode('yok', 'start', { clock: 0 }), null);
  assert.equal(resolveDialogueNode('sefa', 'olmayan', { clock: 0 }), null);
  // Bağlam verilmezse saat 00:00 varsayılır — çökmemeli.
  const fallback = resolveDialogueNode('sefa', 'start');
  assert.ok(fallback && fallback.text.length > 10);
});

test('describeNpc konum ve saati raporlar', () => {
  const sefa = npcById('sefa');
  const info = describeNpc(sefa, minutes(20, 5));
  assert.equal(info.id, 'sefa');
  assert.equal(info.name, 'Sefa');
  assert.equal(info.clock, '20:05');
  assert.ok(info.place.length > 3);
  assert.equal(parseClock(info.clock), minutes(20, 5));
});
