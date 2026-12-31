/**
 * KAT SÖZLEŞMESİ (ALAN 04) — dört ana seviyenin tek kaynağı.
 *
 * Kural: kat sayısı, kimlik, Türkçe başlık, kot ve sıralama burada tanımlanır.
 * `src/data/building.js`, `src/world/plan.js`, `src/world/locate.js`, HUD ve harita
 * etiketlerini buradan türetir; ayrı dosyalarda kat adı tekrar yazılmaz.
 *
 * BELİRSİZLİK KAYDI
 * Kullanıcı bir noktada "3. Kat" ifadesini kullandı ama doğrulanmış dört seviye
 * bodrum + zemin + 1. kat + 2. kat'tır. Bu yüzden beşinci tam kat ÜRETİLMEZ;
 * 12. sınıf alanı üst kattaki ayrı bir kanat (`grade-12-wing`) olarak modellenir.
 * Karar `docs/architecture-assumptions.md` içinde de yazılıdır.
 */

/** Ana seviyeler; `order` küçükten büyüğe kottur. */
export const FLOOR_CONTRACT = Object.freeze({
  basement: Object.freeze({
    id: 'basement',
    label: 'Bodrum',
    shortLabel: 'B',
    mapLabel: 'Bodrum',
    order: 0,
    elevation: -3.2,
    provisional: false
  }),
  ground: Object.freeze({
    id: 'ground',
    label: 'Giriş Katı',
    shortLabel: '0',
    mapLabel: 'Zemin',
    order: 1,
    elevation: 0,
    provisional: false
  }),
  'level-1': Object.freeze({
    id: 'level-1',
    label: '1. Kat',
    shortLabel: '1',
    mapLabel: '1. Kat',
    order: 2,
    elevation: 3.2,
    provisional: false
  }),
  'level-2': Object.freeze({
    id: 'level-2',
    label: '2. Kat',
    shortLabel: '2',
    mapLabel: '2. Kat',
    order: 3,
    elevation: 6.4,
    provisional: false
  })
});

/** Yalnız dört ana seviye; harita/HUD düğmeleri bu sırayla üretilir. */
export const FLOOR_ORDER = Object.freeze(['basement', 'ground', 'level-1', 'level-2']);

/**
 * Ana kat olmayan alt bölgeler. Beşinci kat değildir; mevcut bir katın parçasıdır.
 */
export const SUB_AREAS = Object.freeze({
  'grade-12-wing': Object.freeze({
    id: 'grade-12-wing',
    floorId: 'level-2',
    label: '12. Sınıf Bölümü',
    mapLabel: '12. Sınıf Bölümü (geçici konum)',
    roomIds: Object.freeze(['l2-g12-1', 'l2-g12-2', 'l2-g12-3']),
    provisional: true,
    raisesFloorCount: false,
    note: '“3. Kat” ifadesi beşinci kat olarak yorumlanmaz; 2. kattaki ayrı kanattır.'
  })
});

export function isKnownFloor(id) {
  return Object.prototype.hasOwnProperty.call(FLOOR_CONTRACT, id);
}

/** Bilinmeyen kimlikte null döner; uydurma etiket üretilmez. */
export function floorContract(id) {
  return isKnownFloor(id) ? FLOOR_CONTRACT[id] : null;
}

export function floorLabel(id) {
  return floorContract(id)?.label ?? null;
}

/** Harita düğmeleri: yalnız dört seçenek, sözleşme sırasıyla. */
export function floorOptions() {
  return FLOOR_ORDER.map((id) => {
    const f = FLOOR_CONTRACT[id];
    return { id: f.id, label: f.mapLabel };
  });
}

/** Kot ile kat bulma; `y` ayak kotudur. */
export function floorAtElevation(y, tolerance = 0.6) {
  for (const id of FLOOR_ORDER) {
    const f = FLOOR_CONTRACT[id];
    if (y >= f.elevation - tolerance && y < f.elevation + 3.2) return f;
  }
  return null;
}

/** Bir alt bölgenin bağlı olduğu kat; alt bölge yoksa null. */
export function subAreaFloor(id) {
  return SUB_AREAS[id]?.floorId ?? null;
}

/**
 * Kat listesini sözleşmeyle karşılaştırır. Boş dizi = uyumlu.
 * Oyun çökmesin diye `plan.js` sonucu uyarı olarak taşır, fırlatmaz.
 */
export function validateFloors(floors) {
  const problems = [];
  if (!Array.isArray(floors)) return ['kat listesi dizi değil'];
  if (floors.length !== FLOOR_ORDER.length) {
    problems.push(`kat sayısı ${floors.length}, beklenen ${FLOOR_ORDER.length}`);
  }
  const seen = new Set();
  for (const floor of floors) {
    const contract = floorContract(floor.id);
    if (!contract) {
      problems.push(`sözleşmede olmayan kat: ${floor.id}`);
      continue;
    }
    if (seen.has(floor.id)) problems.push(`yinelenen kat: ${floor.id}`);
    seen.add(floor.id);
    if (floor.label !== contract.label) {
      problems.push(`${floor.id}: etiket "${floor.label}" ≠ "${contract.label}"`);
    }
    if (Math.abs(floor.elevation - contract.elevation) > 1e-6) {
      problems.push(`${floor.id}: kot ${floor.elevation} ≠ ${contract.elevation}`);
    }
  }
  for (const id of FLOOR_ORDER) if (!seen.has(id)) problems.push(`eksik kat: ${id}`);
  const elevations = floors.filter((f) => contractOf(f.id)).map((f) => f.elevation);
  for (let i = 1; i < elevations.length; i += 1) {
    if (elevations[i] <= elevations[i - 1]) problems.push('kat kotları artan değil');
  }
  return problems;
}

function contractOf(id) {
  return floorContract(id);
}
