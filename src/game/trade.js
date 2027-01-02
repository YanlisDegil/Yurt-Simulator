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
    round: 0,
    state: 'open', // open | settled | walked
    history: [start]
  };
}

/**
 * Pazarlık hamlesi.
 * - `push`: "biraz indir" — 2 turda en fazla %12 indirim; başarısızsa +%6 zam.
 * - `walk`: çekip gitme tehdidi — risk; satıcı yumuşarsa −%15, sertleşirse
 *   oturum kapanır (`walked`) ve fiyat artar.
 * - `accept`: mevcut fiyatı kabul et (satın alma çağıran tarafta yapılır).
 */
export function bargainTurn(session, move, { state, minutes = 0 } = {}) {
  if (!session || session.state !== 'open') return { ok: false, reason: 'kapalı', session };
  const trust = trustOf(state, session.vendor);
  // Pazarlık yeteneği: güven + saat. 0…1 arası.
  const skill = Math.max(0.05, Math.min(0.95, trust / 120 + (windowAt(minutes).id === 'break' ? 0.05 : 0.2)));

  if (move === 'accept') {
    session.state = 'settled';
    return { ok: true, accepted: true, price: session.current, session };
  }

  if (move === 'push') {
    session.round += 1;
    const discount = 0.06 + skill * 0.08; // %6…%14
    if (session.round > 2) {
      // Israr fiyatı yükseltir.
      session.current = Math.round(session.current * 1.04);
      session.state = 'settled';
      return { ok: false, reason: 'sıkıldı', price: session.current, session };
    }
    if (Math.random() < 0.25 + skill * 0.5) {
      session.current = Math.max(1, Math.round(session.current * (1 - discount)));
      session.history.push(session.current);
      return { ok: true, price: session.current, session };
    }
    session.current = Math.round(session.current * 1.05);
    session.history.push(session.current);
    return { ok: false, reason: 'pazarlık tutmadı', price: session.current, session };
  }

  if (move === 'walk') {
    session.round += 1;
    const softens = Math.random() < 0.35 + skill * 0.4;
    if (softens) {
      session.current = Math.max(1, Math.round(session.current * 0.85));
      session.state = 'settled';
      session.history.push(session.current);
      return { ok: true, reason: 'satıcı yumuşadı', price: session.current, session };
    }
    session.current = Math.round(session.current * 1.02);
    session.state = 'walked';
    session.history.push(session.current);
    return { ok: false, reason: 'satıcı bırakmadı', price: session.current, session };
  }

  return { ok: false, reason: 'bilinmeyen hamle', session };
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
