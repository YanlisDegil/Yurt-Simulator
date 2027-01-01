/**
 * r20 — ODA/KARAKTER YERLEŞİMİ (kullanıcı tarifi, kalıcı test)
 *
 *   102 → oyuncu + Ali + Hasan   (102 oyuncunun odası — mevcut kural)
 *   103 → Sefa, Kemal, Semih, Muhammet Talha   (102'nin SAĞI)
 *   101 → Ömer, Bayram, Süleyman, Mahir        (102'nin SOLU)
 *   106 → Doğukan, Zekeriya, Efe, Rıfat
 *   107 → BOŞ
 *   Öğretmen odası → Bülent Kaya
 *   2. kat 12-A → Sinem Kurutman
 *
 * Mevcut üç karakter (Sefa/Kemal/Semih) SİLİNMEZ: model, özellik ve diyalogları
 * korunur; yalnız kaldıkları oda bilgisi güncellenir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { NPC_DEFINITIONS, DIALOGUES, npcById } from '../../src/world/npc-spec.js';

const plan = buildPlan();

/** Ev sahibi olmayan (boş) odalar: 107 ve numaralandırılmamış diğer odalar. */
const EXPECTED_HOME = {
  'l1-room-102': ['ali', 'hasan'],
  'l1-room-103': ['sefa', 'semih', 'kemal', 'muhammet-talha'],
  'l1-room-101': ['omer', 'bayram', 'suleyman', 'mahir'],
  'l1-room-106': ['dogukan', 'zekeriya', 'efe', 'rifat'],
  'l1-teacher': ['bulent-kaya'],
  'l2-g12': ['sinem-kurutman']
};

const homeOf = (id) => npcById(id).homeRoomId;

test('r20 — oda/karakter tablosu birebir uygulanmış', () => {
  for (const [roomId, ids] of Object.entries(EXPECTED_HOME)) {
    const actual = NPC_DEFINITIONS.filter((npc) => npc.homeRoomId === roomId).map((npc) => npc.id).sort();
    assert.deepEqual(actual, [...ids].sort(), `${roomId}: yerleşim farklı`);
  }
  // Tabloda olmayan hiçbir oda ev olarak kullanılmaz.
  const declared = new Set(Object.keys(EXPECTED_HOME));
  for (const npc of NPC_DEFINITIONS) {
    assert.ok(declared.has(npc.homeRoomId), `${npc.id}: beklenmeyen ev odası ${npc.homeRoomId}`);
  }
});

test('r20 — 107 odası boş, 102 oyuncunun odası', () => {
  assert.equal(NPC_DEFINITIONS.some((npc) => npc.homeRoomId === 'l1-room-107'), false, '107 boş olmalı');
  const floor = plan.floors.find((f) => f.id === 'level-1');
  const room102 = floor.rooms.find((r) => r.id === 'l1-room-102');
  assert.ok(room102, '102 yok');
  assert.equal(room102.number ?? '102', '102');
  // 103, 102'nin sağında (daha güneyde); 101 solunda (daha kuzeyde).
  const zOf = (id) => floor.rooms.find((r) => r.id === id).bounds.minZ;
  assert.ok(zOf('l1-room-101') < zOf('l1-room-102'), '101, 102’nin solunda değil');
  assert.ok(zOf('l1-room-103') > zOf('l1-room-102'), '103, 102’nin sağında değil');
  // 106/107 koridorun KARŞI (doğu) kanadındadır ve yan yanadır.
  //
  // NOT (kullanıcıya raporlanacak): oda numaraları kanonik sırayla 105 → 106 →
  // 107 güneye doğru gider; bu yüzden 103'ün TAM karşısındaki oda 106'dır,
  // 107 ise 106'nın yanındadır (104'ün karşısı). Numaralar keyfî
  // değiştirilmedi; karakter yerleşimi (106 = dört kişi, 107 = boş) birebir
  // uygulandı. Doğu kanadının aynalanması istenirse tek satırlık veri değişikliği.
  const r103 = floor.rooms.find((r) => r.id === 'l1-room-103');
  const r106 = floor.rooms.find((r) => r.id === 'l1-room-106');
  const r107 = floor.rooms.find((r) => r.id === 'l1-room-107');
  assert.ok(r106.bounds.minX > 0 && r107.bounds.minX > 0, '106/107 doğu kanadında değil');
  assert.ok(r103.bounds.maxX < 0, '103 batı kanadında değil');
  assert.ok(
    Math.abs(r107.bounds.minZ - r106.bounds.maxZ) < 0.01 || Math.abs(r106.bounds.minZ - r107.bounds.maxZ) < 0.01,
    '106 ile 107 yan yana değil'
  );
  assert.ok(Math.abs(r103.bounds.minZ - r106.bounds.minZ) < 0.01, '106, 103’ün karşısında değil');
});

test('r20 — mevcut üç karakter korunur: model, özellik, diyalog', () => {
  for (const id of ['sefa', 'semih', 'kemal']) {
    const npc = npcById(id);
    assert.ok(npc, `${id} silinmiş`);
    assert.ok(npc.name && npc.role, `${id}: ad/rol eksik`);
    assert.ok(npc.height > 1.5 && npc.height < 2.0, `${id}: boy aralığı`);
    assert.ok(npc.colors?.skin, `${id}: renk tanımı`);
    assert.ok(npc.stations?._default, `${id}: varsayılan durak`);
    assert.ok(DIALOGUES[id]?.start, `${id}: diyalog ağacı yok`);
    assert.ok(npc.tag, `${id}: etiket yok`);
  }
  // Roller korunur (r19 ile aynı).
  assert.equal(npcById('sefa').role, 'Kantinci');
  assert.equal(npcById('semih').role, 'Etüt Başkanı');
  assert.equal(npcById('kemal').role, 'Öğrenci');
});

test('r20 — yeni karakterler: Bülent Kaya hoca olarak işlevli', () => {
  const hoca = npcById('bulent-kaya');
  assert.equal(hoca.name, 'Bülent Kaya');
  assert.equal(hoca.role, 'Nöbetçi Öğretmen');
  assert.equal(hoca.tag, 'HOCA');
  assert.equal(hoca.homeRoomId, 'l1-teacher');
  // Öğrenci kalıbından farklı: gömlek + kravat yakası (uniformAlt), öğrenci
  // üniforması değil; ayrıca saat bazlı nöbet/etüt durakları var.
  assert.equal(hoca.colors.shirt, 'shirt');
  assert.equal(hoca.teacher, true, 'hoca işareti yok');
  const phases = Object.keys(hoca.stations);
  for (const phase of ['morning', 'study-1', 'study-2', 'lights-out']) {
    assert.ok(phases.includes(phase), `hoca ${phase} durağı yok`);
  }
  // Öğrenciden farklı görev alanı: etütte gözetmen, koridorda nöbette.
  assert.equal(hoca.stations['study-1'].roomId, 'l1-study');
  assert.equal(hoca.stations.morning.roomId, 'level-1-corridor');
  assert.ok(DIALOGUES['bulent-kaya'].start, 'hoca diyaloğu yok');
  // Öğrencilerle aynı cümleyi tekrarlamaz: diyalog metinleri benzersiz.
});

test('r20 — Sinem Kurutman: model, kişilik, rutin, işlev', () => {
  const sinem = npcById('sinem-kurutman');
  assert.equal(sinem.name, 'Sinem Kurutman');
  assert.equal(sinem.floorId, 'level-2');
  assert.equal(sinem.homeRoomId, 'l2-g12');
  assert.equal(sinem.hairStyle, 'ponytail');
  assert.ok(sinem.stations._default && sinem.stations['study-1'], 'rutin durakları eksik');
  // İşlev: yurt gazetesi + nöbet çizelgesi (hikâye/görev bağlantısı).
  const tree = DIALOGUES['sinem-kurutman'];
  const texts = Object.values(tree).map((node) => (typeof node.text === 'function' ? node.text({ clock: 0 }) : node.text));
  assert.ok(texts.some((t) => /gazete/i.test(t)), 'gazete işlevi diyalogda yok');
  assert.ok(texts.some((t) => /çizelge/i.test(t)), 'nöbet çizelgesi işlevi diyalogda yok');
});

test('r20 — NPC diyalogları tekrar etmez (aynı cümle iki kez yok)', () => {
  const seen = new Map();
  for (const [npcId, tree] of Object.entries(DIALOGUES)) {
    for (const [nodeId, node] of Object.entries(tree)) {
      const text = typeof node.text === 'function' ? node.text({ clock: 12 * 60 }) : node.text;
      assert.ok(typeof text === 'string' && text.length > 10, `${npcId}/${nodeId}: metin yok`);
      const key = text.trim();
      assert.equal(seen.has(key), false, `${npcId}/${nodeId} ile ${seen.get(key)} aynı cümle`);
      seen.set(key, `${npcId}/${nodeId}`);
    }
  }
});

test('r20 — her NPC bir odada yaşıyor ve odası gerçek', () => {
  const roomIds = new Set(plan.floors.flatMap((floor) => floor.rooms.map((room) => room.id)));
  for (const npc of NPC_DEFINITIONS) {
    assert.ok(roomIds.has(npc.homeRoomId), `${npc.id}: ${npc.homeRoomId} planda yok`);
    const floor = plan.floors.find((f) => f.id === npc.floorId);
    assert.ok(floor, `${npc.id}: kat yok`);
  }
});
