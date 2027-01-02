/**
 * ODA KİMLİĞİ GÖÇÜ (ALAN 10)
 *
 * 1. kat odaları önce 101–110 numaralarıyla, sonra (numaralar doğrulanmadığı
 * sırada) `level-1-room-a … -j` harf kimlikleriyle anıldı. Gerçek yurt planı
 * netleştiğinde 1. kat odaları 101–107 olarak sabitlendi (108 yok).
 *
 * Eski kayıtlar `roomId` alanında eski kimlikleri taşır. Bu tablo olmadan oyuncu
 * kaydı "bilinmeyen oda"ya düşer. Eşleme deterministiktir ve **tek yönlüdür**;
 * eski kimlik asla yeniden üretilmez.
 */

export const LEGACY_ROOM_MAP = Object.freeze({
  // 1. kat: eski numaralar → gerçek numaralar
  'level-1-room-101': 'l1-room-101',
  'level-1-room-102': 'l1-room-102',
  'level-1-room-103': 'l1-room-103',
  'level-1-room-104': 'l1-room-104',
  'level-1-room-105': 'l1-room-105',
  'level-1-room-106': 'l1-room-106',
  'level-1-room-107': 'l1-room-107',
  // 108–110 numaralı odalar gerçek planda yok. r23 referans planında 1. katta
  // etüt salonu kalmadı (mescit + ıslak hacimler geldi); salon 2. kata taşındı.
  'level-1-room-108': 'l2-study',
  'level-1-room-109': 'l2-study',
  'level-1-room-110': 'l2-study',
  // 1. kat: geçici harf kimlikleri (önceki sürüm kayıtları)
  'level-1-room-a': 'l1-room-101',
  'level-1-room-b': 'l1-room-102',
  'level-1-room-c': 'l1-room-103',
  'level-1-room-d': 'l1-room-104',
  'level-1-room-e': 'l1-room-105',
  'level-1-room-f': 'l1-room-106',
  'level-1-room-g': 'l1-room-107',
  'level-1-room-h': 'l2-study',
  'level-1-room-i': 'l1-wet-a',
  'level-1-room-j': 'l1-wet-b',
  // 2. kat: eski 201–206 ve ortak alanlar yeni düzene
  'level-2-room-201': 'l2-room-101',
  'level-2-room-202': 'l2-g12',
  'level-2-room-203': 'l2-g12',
  'level-2-room-204': 'l2-g12',
  'level-2-room-205': 'l2-study',
  'level-2-room-206': 'l2-study',
  'l2-bath': 'l2-wet',
  'l2-g12-wc': 'l2-wet',
  // 2. kat yeniden düzenlendi: tenis/öğretmen odaları ve 12-A/B/C odaları
  // kaldırıldı (kullanıcı tarifi: sağda etüt + bir oda, solda bir oda).
  'l2-tennis': 'l2-study',
  'l2-teacher': 'l2-room-101',
  'l2-g12-1': 'l2-g12',
  'l2-g12-2': 'l2-g12',
  'l2-g12-3': 'l2-g12',
  // r23: 1. kattaki tek ıslak hacim üç bloğa ayrıldı; eski kayıt ilk bloğa düşer.
  'l1-wet': 'l1-wet-a',
  'l1-study': 'l2-study'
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
