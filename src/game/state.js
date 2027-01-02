/**
 * ORTAK OYUN DURUMU (r20 · Aşama 2)
 *
 * Tek doğruluk kaynağı: para, envanter, ilişkiler, görevler, bayraklar ve olay
 * günlüğü **burada** tutulur. Diyalog, görev, ticaret ve arayüz aynı nesneyi
 * paylaşır; hiçbir sistem kendi kopyasını üretmez.
 *
 * Tasarım kararları:
 * - Saf veri: Three.js/DOM/localStorage yok (depo enjekte edilir) → testte
 *   bellek içi depo ile çalışır.
 * - Para ve envanter **kayıtta** yaşar; diyalog metninde geçen tutarlar bu
 *   durumun üstünde çalışır.
 * - Bozuk/eksik kayıt çökme değil, temiz başlangıç üretir (`loadState` null).
 */

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'yurt-save';
export const START_MONEY = 120;

/** Envanterde tutulabilecek eşya tanımları (ticaret fiyatlarıyla). */
export const ITEM_DEFINITIONS = Object.freeze({
  simit: { name: 'Simit', buy: 5, sell: 2, kind: 'food', note: 'Sıcakken daha iyi.' },
  cay: { name: 'Çay', buy: 4, sell: 1, kind: 'food', note: 'Kantin çayı, ince belli bardak.' },
  'el-feneri': { name: 'El feneri', buy: 60, sell: 30, kind: 'tool', note: 'Bodrumda ışık.' },
  pil: { name: 'Pil', buy: 25, sell: 10, kind: 'tool', note: 'Fener için yedek.' },
  'ingiliz-anahtari': { name: 'İngiliz anahtarı', buy: 120, sell: 55, kind: 'tool', note: 'Paslı vana için.' },
  'not-defteri': { name: 'Not defteri', buy: 0, sell: 0, kind: 'quest', note: 'Talha’nın el yazısı.' },
  'telsiz-gunlugu': { name: 'Telsiz günlüğü', buy: 0, sell: 0, kind: 'quest', note: 'Saat saat kim neredeydi.' },
  'defter-sayfalari': { name: 'Defter sayfaları', buy: 0, sell: 0, kind: 'quest', note: 'Son üç ay.' },
  'fatura-kopyalari': { name: 'Fatura kopyaları', buy: 0, sell: 0, kind: 'quest', note: 'Yemek faturaları.' },
  'kurulus-senedi': { name: 'Kuruluş senedi', buy: 0, sell: 0, kind: 'quest', note: 'Kurutman imzalı.' },
  'gazete-1': { name: 'Yurt Gazetesi — 1. sayı', buy: 0, sell: 0, kind: 'quest', note: 'Manşet: yurdumuz kapanıyor mu?' },
  'gazete-2': { name: 'Yurt Gazetesi — 2. sayı', buy: 0, sell: 0, kind: 'quest', note: '300 adet basıldı.' },
  'ses-kaydi': { name: 'Ses kaydı', buy: 0, sell: 0, kind: 'quest', note: '03:10, üç adım.' },
  'eski-yillik': { name: 'Eski yıllık', buy: 0, sell: 45, kind: 'book', note: '1998–2010 arası.' },
  'gitar-teli': { name: 'Gitar teli', buy: 35, sell: 12, kind: 'tool', note: 'Mahir için.' },
  'kedi-mamasi': { name: 'Kedi maması', buy: 40, sell: 15, kind: 'food', note: 'Sahanlıktaki kedi için.' },
  'zarf-107': { name: '107’nin zarfı', buy: 0, sell: 0, kind: 'quest', note: 'Kurucunun vasiyeti.' }
});

export function itemName(id) {
  return ITEM_DEFINITIONS[id]?.name ?? id;
}

function emptyRelationships(ids) {
  const table = {};
  for (const id of ids) table[id] = { trust: 0, respect: 0 };
  return table;
}

/**
 * @param {{npcIds?: string[], relationships?: object}} options
 */
export function createGameState({ npcIds = [], relationships = {} } = {}) {
  return {
    version: SAVE_VERSION,
    day: 1,
    money: START_MONEY,
    reputation: 0,
    inventory: {},
    relationships: { ...emptyRelationships(npcIds), ...relationships },
    quests: {},
    flags: {},
    log: [],
    stats: { questsCompleted: 0, moneyEarned: 0, moneySpent: 0, itemsBought: 0, itemsSold: 0 }
  };
}

/* ------------------------------------------------------------------ para */

export function money(state) {
  return state.money;
}

export function canAfford(state, amount) {
  return Number.isFinite(amount) && amount >= 0 && state.money >= amount;
}

/** Para ekler. Negatif tutar reddedilir (harcama için `spend`). */
export function addMoney(state, amount, reason = '') {
  if (!Number.isFinite(amount) || amount <= 0) return state.money;
  state.money += amount;
  state.stats.moneyEarned += amount;
  pushLog(state, { kind: 'money', delta: amount, reason });
  return state.money;
}

/**
 * Para harcar. Yetersizse **hiçbir şey değişmez** ve false döner: para asla
 * negatife düşmez.
 */
export function spend(state, amount, reason = '') {
  if (!Number.isFinite(amount) || amount < 0) return false;
  if (state.money < amount) return false;
  state.money -= amount;
  state.stats.moneySpent += amount;
  pushLog(state, { kind: 'money', delta: -amount, reason });
  return true;
}

/* -------------------------------------------------------------- envanter */

export function itemCount(state, id) {
  return state.inventory[id] ?? 0;
}

export function addItem(state, id, count = 1) {
  if (!id || !ITEM_DEFINITIONS[id]) return itemCount(state, id);
  if (!Number.isFinite(count) || count <= 0) return itemCount(state, id);
  state.inventory[id] = itemCount(state, id) + Math.floor(count);
  pushLog(state, { kind: 'item', id, delta: Math.floor(count) });
  return state.inventory[id];
}

/** Eşya çıkarır; yeterli yoksa hiçbir şey değişmez ve false döner. */
export function removeItem(state, id, count = 1) {
  const have = itemCount(state, id);
  if (!Number.isFinite(count) || count <= 0 || have < count) return false;
  const left = have - Math.floor(count);
  if (left <= 0) delete state.inventory[id];
  else state.inventory[id] = left;
  pushLog(state, { kind: 'item', id, delta: -Math.floor(count) });
  return true;
}

export function hasItem(state, id, count = 1) {
  return itemCount(state, id) >= count;
}

export function inventoryList(state) {
  return Object.entries(state.inventory)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, count, name: itemName(id), def: ITEM_DEFINITIONS[id] ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

/* ------------------------------------------------------------- ilişkiler */

export function ensureRelationship(state, npcId) {
  if (!state.relationships[npcId]) state.relationships[npcId] = { trust: 0, respect: 0 };
  return state.relationships[npcId];
}

export function trustOf(state, npcId) {
  return state.relationships[npcId]?.trust ?? 0;
}

/** Güveni 0…100 aralığında değiştirir. */
export function changeTrust(state, npcId, delta) {
  const rel = ensureRelationship(state, npcId);
  const before = rel.trust;
  rel.trust = Math.max(0, Math.min(100, rel.trust + delta));
  if (rel.trust !== before) pushLog(state, { kind: 'trust', npcId, delta: rel.trust - before });
  return rel.trust;
}

export function changeRespect(state, npcId, delta) {
  const rel = ensureRelationship(state, npcId);
  rel.respect = Math.max(-50, Math.min(50, rel.respect + delta));
  return rel.respect;
}

/* ------------------------------------------------------- bayrak / günlük */

export function setFlag(state, key, value = true) {
  state.flags[key] = value;
  return value;
}

export function flagOf(state, key, fallback = false) {
  return key in state.flags ? state.flags[key] : fallback;
}

/** Olay günlüğü: en fazla 200 kayıt (bellek şişmesin). */
export function pushLog(state, entry) {
  state.log.push({ day: state.day, ...entry });
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
  return state.log;
}

export function advanceDay(state, days = 1) {
  state.day += Math.max(1, Math.floor(days));
  return state.day;
}

/* ----------------------------------------------------------- doğrulama */

/** Kaydı güvenli biçime indirger; bozuk alanlar varsayılana döner. */
export function sanitizeState(raw, { npcIds = [] } = {}) {
  const state = createGameState({ npcIds });
  if (!raw || typeof raw !== 'object') return state;

  if (Number.isFinite(raw.day) && raw.day >= 1) state.day = Math.floor(raw.day);
  if (Number.isFinite(raw.money)) state.money = Math.max(0, Math.floor(raw.money));
  if (Number.isFinite(raw.reputation)) state.reputation = Math.floor(raw.reputation);

  if (raw.inventory && typeof raw.inventory === 'object') {
    for (const [id, count] of Object.entries(raw.inventory)) {
      if (ITEM_DEFINITIONS[id] && Number.isFinite(count) && count > 0) {
        state.inventory[id] = Math.floor(count);
      }
    }
  }

  if (raw.relationships && typeof raw.relationships === 'object') {
    for (const [id, rel] of Object.entries(raw.relationships)) {
      if (!rel || typeof rel !== 'object') continue;
      state.relationships[id] = {
        trust: Number.isFinite(rel.trust) ? Math.max(0, Math.min(100, rel.trust)) : 0,
        respect: Number.isFinite(rel.respect) ? Math.max(-50, Math.min(50, rel.respect)) : 0
      };
    }
  }

  if (raw.quests && typeof raw.quests === 'object') {
    for (const [id, quest] of Object.entries(raw.quests)) {
      if (!quest || typeof quest !== 'object') continue;
      const status = ['offered', 'active', 'completed', 'declined', 'failed'].includes(quest.status)
        ? quest.status
        : 'active';
      state.quests[id] = {
        status,
        step: Number.isFinite(quest.step) ? Math.max(0, Math.floor(quest.step)) : 0,
        startedDay: Number.isFinite(quest.startedDay) ? Math.floor(quest.startedDay) : state.day,
        doneSteps: Array.isArray(quest.doneSteps) ? quest.doneSteps.filter((s) => typeof s === 'string') : []
      };
    }
  }

  if (raw.flags && typeof raw.flags === 'object') {
    for (const [key, value] of Object.entries(raw.flags)) {
      if (typeof key !== 'string') continue;
      state.flags[key] = Boolean(value);
    }
  }

  if (Array.isArray(raw.log)) {
    state.log = raw.log
      .filter((entry) => entry && typeof entry === 'object' && typeof entry.kind === 'string')
      .slice(-200);
  }

  if (raw.stats && typeof raw.stats === 'object') {
    for (const key of Object.keys(state.stats)) {
      if (Number.isFinite(raw.stats[key])) state.stats[key] = raw.stats[key];
    }
  }

  return state;
}

/* --------------------------------------------------------------- kayıt */

export function serializeState(state) {
  return JSON.stringify({ key: SAVE_KEY, version: SAVE_VERSION, savedAt: Date.now(), state });
}

/**
 * Kayıttan yükler. Sürüm uyuşmazlığında göç eder; bozuk JSON'da `null` döner
 * (oyun yeni durumla başlar, çökmez).
 */
export function deserializeState(payload, { npcIds = [] } = {}) {
  if (typeof payload !== 'string' || !payload.trim()) return null;
  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }
  const raw = parsed?.state ?? parsed;
  if (!raw || typeof raw !== 'object') return null;
  if (parsed?.key && parsed.key !== SAVE_KEY) return null;
  const version = Number(parsed?.version ?? raw.version ?? SAVE_VERSION);
  if (!Number.isFinite(version) || version > SAVE_VERSION) return null;
  // v1 tek sürüm; ileride alan göçleri burada yapılacak.
  return sanitizeState(raw, { npcIds });
}

export function saveState(storage, state) {
  if (!storage?.setItem) return false;
  try {
    storage.setItem(SAVE_KEY, serializeState(state));
    return true;
  } catch {
    return false;
  }
}

export function loadState(storage, { npcIds = [] } = {}) {
  if (!storage?.getItem) return null;
  try {
    return deserializeState(storage.getItem(SAVE_KEY), { npcIds });
  } catch {
    return null;
  }
}

export function clearState(storage) {
  try {
    storage?.removeItem?.(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
