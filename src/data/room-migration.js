/**
 * ODA KİMLİĞİ GÖÇÜ (ALAN 10)
 *
 * 1. kattaki odalar 101–110 numaralarıyla anılıyordu. Kullanıcı 101 ve 102'yi
 * 2. katta (sağ blok) tarif ettiği için 1. kat odaları geçici harf etiketlerine
 * (`Oda A … Oda J`) taşındı; 2. kat ise yeni düzenine geçti.
 *
 * Eski kayıtlar `roomId` alanında eski kimlikleri taşır. Bu tablo olmadan oyuncu
 * kaydı "bilinmeyen oda"ya düşer. Eşleme deterministiktir ve **tek yönlüdür**;
 * eski kimlik asla yeniden üretilmez.
 */

export const LEGACY_ROOM_MAP = Object.freeze({
  // 1. kat: numara → harf (kullanıcı numaraları doğrulamadı)
  'level-1-room-101': 'level-1-room-a',
  'level-1-room-102': 'level-1-room-b',
  'level-1-room-103': 'level-1-room-c',
  'level-1-room-104': 'level-1-room-d',
  'level-1-room-105': 'level-1-room-e',
  'level-1-room-106': 'level-1-room-f',
  'level-1-room-107': 'level-1-room-g',
  'level-1-room-108': 'level-1-room-h',
  'level-1-room-109': 'level-1-room-i',
  'level-1-room-110': 'level-1-room-j',
  // 2. kat: eski 201–206 ve ortak alanlar yeni düzene
  'level-2-room-201': 'l2-room-101',
  'level-2-room-202': 'l2-g12-1',
  'level-2-room-203': 'l2-g12-2',
  'level-2-room-204': 'l2-g12-3',
  'level-2-room-205': 'l2-teacher',
  'level-2-room-206': 'l2-tennis',
  'l2-bath': 'l2-wet',
  'l2-g12-wc': 'l2-wet'
});

/**
 * Eski kimliği yeni kimliğe çevirir. Zaten geçerliyse aynen döner; bilinmiyorsa
 * `null` döner (çağıran taraf güvenli bir konuma düşürür, çökmez).
 */
export function migrateRoomId(roomId, knownIds = null) {
  if (!roomId) return null;
  const known = (id) => (knownIds ? knownIds.has(id) : true);
  if (known(roomId)) return roomId;
  const mapped = LEGACY_ROOM_MAP[roomId];
  if (mapped && known(mapped)) return mapped;
  return null;
}

/**
 * Kayıttan gelen oda/konum bilgisini göç ettirir.
 * Dönüş: `{ roomId, migrated, fallback }` — oda bulunamazsa `fallback: true`,
 * oyuncu katın koridor merkezine alınır (kilitlenme yok).
 */
export function migrateSaveLocation(location, plan) {
  const floors = plan?.floors || [];
  const allRooms = floors.flatMap((floor) => floor.rooms);
  const knownIds = new Set(allRooms.map((room) => room.id));
  const requested = location?.roomId ?? null;
  const roomId = migrateRoomId(requested, knownIds);
  if (roomId) {
    return { roomId, migrated: requested !== roomId, fallback: false };
  }
  const floorId = location?.floorId ?? floors[0]?.id ?? null;
  const floor = floors.find((f) => f.id === floorId) || floors[0] || null;
  const corridor = floor?.rooms.find((room) => room.kind === 'corridor') || null;
  return { roomId: corridor?.id ?? null, floorId: floor?.id ?? null, migrated: true, fallback: true };
}

export const LEGACY_ROOM_COUNT = Object.keys(LEGACY_ROOM_MAP).length;
