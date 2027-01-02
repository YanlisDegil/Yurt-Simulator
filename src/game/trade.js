/**
 * TİCARET VE PAZARLIK (r20 · Aşama 2)
 *
 * Para ve eşya **kayıtlı oyun durumunda** değişir: satın alma envantere ekler ve
 * parayı düşer, satış tersini yapar. Fiyat; ilişki (güven), saat (kapanışa
 * yakınlık), toplu alım ve pazarlık geçmişine göre değişir.
 *
 * Pazarlık 3 adımlıdır: teklif → karşı teklif → çekip gitme riski.
 * Başarısız pazarlık fiyatı ARTIRIR (Sefa kurnazdır); doğru anda çekilmek
 * fiyatı düşürür.
 */

import { ITEM_DEFINITIONS } from './state.js';
import { addItem, addMoney, changeTrust, hasItem, itemCount, pushLog, removeItem, spend, trustOf } from './state.js';
import { windowAt } from './clock.js';

/** Kantinin saat başına fiyat çarpanı: kapanışa yakın indirim, teneffüste zam. */
const PHASE_MULTIPLIER = {
  'lights-out': 0.85,
  morning: 0.95,
  breakfast: 1.05,
  school: 1.0,
  free: 1.0,
  'study-1': 1.1,
  break: 1.15,
  'study-2': 1.1,
  evening: 1.05
};

export function basePrice(itemId, side = 'buy') {
  const def = ITEM_DEFINITIONS[itemId];
  if (!def) return null;
  const value = side === 'buy' ? def.buy : def.sell;
  return Number.isFinite(value) ? value : null;
}

/**
 * Satıcının istediği fiyat. `trust` 0…100, `minutes` gün içi dakika.
 * Fiyat asla 1 ₺'nin altına inmez.
 */
export function priceFor(itemId, { state = null, vendor = null, side = 'buy', minutes = 0, count = 1 } = {}) {
  const base = basePrice(itemId, side);
  if (base === null) return null;
  if (base === 0) return 0; // görev eşyası satılmaz/parayla alınmaz

  const trust = vendor && state ? trustOf(state, vendor) : 0;
  const phase = PHASE_MULTIPLIER[windowAt(minutes).id] ?? 1;
  // Güven 0 → +%12, güven 100 → −%12.
  const trustFactor = 1.12 - (trust / 100) * 0.24;
  // 3+ adet alımda %8 indirim.
  const bulkFactor = side === 'buy' && count >= 3 ? 0.92 : 1;
  const raw = base * phase * trustFactor * bulkFactor;
  return Math.max(1, Math.round(raw));
}

/**
 * Pazarlığın taban fiyatı: satıcının **kabul edebileceği en düşük** tutar.
 * Taban; güven arttıkça düşer, teneffüste (kalabalık) yükselir. Hiçbir pazarlık
 * bu tutarın altına inemez — Sefa kurnazdır, zararına satmaz.
 */
export function bargainFloor(itemId, { state = null, vendor = null, minutes = 0, count = 1 } = {}) {
  const list = priceFor(itemId, { state, vendor, side: 'buy', minutes, count });
  if (list === null) return null;
  if (list === 0) return 0;
  const trust = vendor && state ? trustOf(state, vendor) : 0;
  // Güven 0 → liste fiyatının %82'si, güven 100 → %68'i.
  const ratio = 0.82 - (trust / 100) * 0.14;
  return Math.max(1, Math.round(list * ratio));
}

/** Pazarlık oturumu: 2 tur sonuç üretir, 3. turda karar kesinleşir. */
export function createBargain({ itemId, state, vendor, minutes = 0, count = 1 } = {}) {
  const start = priceFor(itemId, { state, vendor, side: 'buy', minutes, count });
  if (start === null) return null;
  return {
    itemId,
    vendor,
    count,
    asked: start,
    current: start,
    floor: bargainFloor(itemId, { state, vendor, minutes, count }),
    round: 0,
    state: 'open', // open | settled | walked
    mood: 'neutral', // neutral | soft | annoyed
    offers: 0,
    history: [start],
    lastMessage: 'Fiyat bu. Pazarlık var mı?'
  };
}

/**
 * Pazarlık hamlesi.
 * - `push`: "biraz indir" — 2 turda en fazla %14 indirim; başarısızsa +%5 zam.
 *   Taban fiyatın altına inilmez. Üçüncü ısrar oturumu kapatır (settled).
 * - `walk`: çekip gitme tehdidi — satıcı yumuşarsa −%15, sertleşirse `walked`.
 * - `offer`: oyuncu **kendi fiyatını** söyler (₺). Tabanın altındaysa satıcı
 *   karşı teklif verir; iki tekliften sonra oturum kapanır.
 * - `accept`: mevcut fiyatı kabul et (satın alma çağıran tarafta yapılır).
 *
 * `random` enjekte edilebilir: testler deterministik çalışır.
 */
export function bargainTurn(session, move, { state, minutes = 0, random = Math.random, offer = null } = {}) {
  if (!session || session.state !== 'open') {
    return { ok: false, reason: 'kapalı', message: 'Bu pazarlık kapandı.', session };
  }
  const trust = trustOf(state, session.vendor);
  // Pazarlık yeteneği: güven + saat. 0…1 arası.
  const skill = Math.max(0.05, Math.min(0.95, trust / 120 + (windowAt(minutes).id === 'break' ? 0.05 : 0.2)));
  const floor = session.floor ?? 1;
  const clampPrice = (value) => Math.max(floor, Math.max(1, Math.round(value)));

  if (move === 'accept') {
    session.state = 'settled';
    session.lastMessage = `${session.current} ₺'ye anlaştık.`;
    return { ok: true, accepted: true, price: session.current, message: session.lastMessage, session };
  }

  if (move === 'push') {
    session.round += 1;
    if (session.round > 2) {
      // Israr fiyatı yükseltir.
      session.current = clampPrice(session.current * 1.04);
      session.state = 'settled';
      session.mood = 'annoyed';
      session.lastMessage = `Israr ettin, fiyat ${session.current} ₺. Başka bir şey?`;
      return { ok: false, reason: 'sıkıldı', price: session.current, message: session.lastMessage, session };
    }
    if (random() < 0.3 + skill * 0.5) {
      const discount = 0.05 + skill * 0.09;
      session.current = clampPrice(session.current * (1 - discount));
      session.mood = 'soft';
      session.history.push(session.current);
      if (state) changeTrust(state, session.vendor, 1);
      session.lastMessage = `Tamam, ${session.current} ₺ olsun.`;
      return { ok: true, price: session.current, message: session.lastMessage, session };
    }
    session.current = clampPrice(session.current * 1.05);
    session.mood = 'annoyed';
    session.history.push(session.current);
    if (state) changeTrust(state, session.vendor, -1);
    session.lastMessage = `Yok kardeşim, ${session.current} ₺. Maliyet bu.`;
    return { ok: false, reason: 'pazarlık tutmadı', price: session.current, message: session.lastMessage, session };
  }

  if (move === 'walk') {
    session.round += 1;
    if (random() < 0.35 + skill * 0.4) {
      session.current = clampPrice(session.current * 0.87);
      session.state = 'settled';
      session.mood = 'soft';
      session.history.push(session.current);
      if (state) changeTrust(state, session.vendor, 1);
      session.lastMessage = `Dur, gitme. ${session.current} ₺ — son.`;
      return { ok: true, reason: 'satıcı yumuşadı', price: session.current, message: session.lastMessage, session };
    }
    session.current = clampPrice(session.current * 1.02);
    session.state = 'walked';
    session.mood = 'annoyed';
    session.history.push(session.current);
    if (state) changeTrust(state, session.vendor, -1);
    session.lastMessage = 'Buyur, kapı orada. Fiyat değişmedi.';
    return { ok: false, reason: 'satıcı bırakmadı', price: session.current, message: session.lastMessage, session };
  }

  if (move === 'offer') {
    const wanted = Math.round(Number(offer));
    if (!Number.isFinite(wanted) || wanted < 1) {
      session.lastMessage = 'Kaç lira vereceksin? Bir sayı söyle.';
      return { ok: false, reason: 'geçersiz teklif', price: session.current, message: session.lastMessage, session };
    }
    session.offers += 1;
    session.history.push(wanted);
    if (wanted >= floor && wanted <= session.current) {
      session.current = wanted;
      session.state = 'settled';
      session.mood = 'soft';
      if (state) changeTrust(state, session.vendor, 1);
      session.lastMessage = `${wanted} ₺'ye tamam, al bakalım.`;
      return { ok: true, accepted: true, price: session.current, message: session.lastMessage, session };
    }
    if (session.offers >= 2) {
      session.state = 'settled';
      session.mood = 'annoyed';
      session.lastMessage = `Bu kadar teklif yeter. ${session.current} ₺, alırsan al.`;
      return { ok: false, reason: 'teklif hakkı bitti', price: session.current, message: session.lastMessage, session };
    }
    // Karşı teklif: oyuncunun teklifi ile mevcut fiyatın ortası (taban korunur).
    const counter = clampPrice((Math.max(wanted, floor) + session.current) / 2);
    session.current = counter;
    if (state) changeTrust(state, session.vendor, -1);
    session.lastMessage = wanted < floor
      ? `O fiyata olmaz. ${counter} ₺ yapayım, son.`
      : `${wanted} ₺ az. ${counter} ₺ olsun.`;
    return { ok: false, reason: 'karşı teklif', price: session.current, message: session.lastMessage, session };
  }

  return { ok: false, reason: 'bilinmeyen hamle', message: 'Ne yapmak istediğini anlamadım.', session };
}

/**
 * MAĞAZA PANELİ için tek çağrı: satıcının menüsü, oyuncunun satabilecekleri,
 * para ve güven. Arayüz bu nesneyi çizer; fiyat mantığı burada kalır.
 */
export function shopFor(vendorId, { state, minutes = 0 } = {}) {
  if (!state) return null;
  const menu = menuFor(vendorId, { state, minutes });
  return {
    vendorId,
    money: state.money,
    trust: Math.round(trustOf(state, vendorId)),
    phase: windowAt(minutes).id,
    items: menu.map((entry) => ({
      ...entry,
      floor: bargainFloor(entry.id, { state, vendor: vendorId, minutes }),
      note: ITEM_DEFINITIONS[entry.id]?.note ?? ''
    })),
    sellables: sellableItems(state).map((entry) => ({
      ...entry,
      name: ITEM_DEFINITIONS[entry.id]?.name ?? entry.id
    }))
  };
}

/**
 * Satın alma: para düşer, eşya envantere girer. Yetersiz parada **hiçbir şey
 * değişmez**.
 */
export function buy(state, { itemId, vendor, price, count = 1, minutes = 0 } = {}) {
  const unit = Number.isFinite(price) ? price : priceFor(itemId, { state, vendor, minutes, count });
  if (unit === null) return { ok: false, reason: 'bilinmeyen eşya' };
  const total = unit * count;
  if (!spend(state, total, `alış:${itemId}`)) return { ok: false, reason: 'para yetersiz', price: total };
  addItem(state, itemId, count);
  state.stats.itemsBought += count;
  if (vendor) changeTrust(state, vendor, 1);
  pushLog(state, { kind: 'trade', side: 'buy', itemId, count, total });
  return { ok: true, price: total, unit };
}

/** Satış: eşya envanterden çıkar, para eklenir. */
export function sell(state, { itemId, vendor, price, count = 1, minutes = 0 } = {}) {
  if (!hasItem(state, itemId, count)) return { ok: false, reason: 'envanterde yok' };
  const unit = Number.isFinite(price) ? price : priceFor(itemId, { state, vendor, side: 'sell', minutes, count });
  if (unit === null) return { ok: false, reason: 'bilinmeyen eşya' };
  if (!removeItem(state, itemId, count)) return { ok: false, reason: 'envanterde yok' };
  const total = unit * count;
  addMoney(state, total, `satış:${itemId}`);
  state.stats.itemsSold += count;
  if (vendor) changeTrust(state, vendor, 1);
  pushLog(state, { kind: 'trade', side: 'sell', itemId, count, total });
  return { ok: true, price: total, unit };
}

/** Envanterdeki satılabilir eşyalar (görev eşyaları satılamaz). */
export function sellableItems(state) {
  return Object.keys(state.inventory)
    .filter((id) => (ITEM_DEFINITIONS[id]?.sell ?? 0) > 0)
    .map((id) => ({ id, count: itemCount(state, id), price: basePrice(id, 'sell') }));
}

/** Kantin menüsü: Sefa’nın sattığı eşyalar ve güncel fiyatları. */
export const VENDOR_MENUS = Object.freeze({
  sefa: ['simit', 'cay', 'pil', 'el-feneri'],
  suleyman: ['cay'],
  'muhammet-talha': ['not-defteri']
});

export function menuFor(vendorId, { state, minutes = 0 } = {}) {
  const items = VENDOR_MENUS[vendorId] ?? [];
  return items
    .map((id) => ({
      id,
      name: ITEM_DEFINITIONS[id]?.name ?? id,
      price: priceFor(id, { state, vendor: vendorId, minutes })
    }))
    .filter((entry) => Number.isFinite(entry.price));
}
