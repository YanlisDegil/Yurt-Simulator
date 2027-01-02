/**
 * NPC ROTASI — kim, hangi saatte, nerede?
 *
 * Kullanıcı geri bildirimi (r22): "herkes kendi odasına veya tenise filan gitsin;
 * hepsi aynı anda aynı yere gidince mantıksız oluyor." Bu yüzden program artık
 * üç şeyi birlikte söyler:
 *
 *   1. **Yer**  — oda / etüt salonu / yemekhane / koridor / çamaşır odası / sınıf / öğretmen odası,
 *   2. **Kot**  — `otur`, `yat` veya `ayakta` (mobilyadan türetilmiş gerçek nokta),
 *   3. **Sıra** — aynı yerdeki ikinci kişi farklı sandalyeye/pencereye oturur.
 *
 * Koordinatlar `src/data/room-seats.js` içinden gelir; o dosya mobilya düzeninden
 * **üretilir** (`tools/data/build-room-seats.mjs`). Böylece "oturuyor" görünen NPC
 * havada oturmaz: kalçası sandalyenin üstünde, sırtı sırtlığa dönük olur.
 *
 * Simülasyon konumu (**x, z**) her zaman mobilyanın dışındaki boş yaklaşma
 * noktasıdır; gövde koltuğa çizim katmanında taşınır (`src/render/npc-render.js`).
 * Bu ayrım sayesinde NPC'ler mobilyaya girmez ama oturuyormuş gibi görünür.
 *
 * Saf veri + saf fonksiyon: Three.js, DOM ve sahne yok → Node testlerinde
 * doğrudan çalışır.
 */

import { ROOM_SEATS, CORRIDOR_SPOTS, DINING_SPOTS } from './room-seats.js';

/** Oyundaki program pencereleri (sıra `src/game/clock.js` ile aynı). */
export const ROTA_PHASES = Object.freeze([
  'lights-out',
  'morning',
  'breakfast',
  'school',
  'free',
  'study-1',
  'break',
  'study-2',
  'evening'
]);

/**
 * Ayakta durulan serbest noktalar. `ROOM_SEATS` yalnız mobilya verir; nöbet
 * tutan öğretmen, tahtanın önünde bekleyen etüt başkanı gibi kişiler ayakta
 * durur. Hepsi çarpışma dünyasında boş (test: npc-seating).
 */
export const STANDING_SPOTS = Object.freeze({
  'l2-study': [
    { id: 'l2-study-stand-1', x: -4.2, z: -2.8, rotY: 0, label: 'tahtanın önünde' },
    { id: 'l2-study-stand-2', x: -3.4, z: -1.0, rotY: Math.PI, label: 'etüt salonunda ayakta' }
  ],
  'l1-teacher': [
    { id: 'l1-teacher-stand-1', x: -5.4, z: 0.6, rotY: Math.PI, label: 'öğretmen odasında ayakta' }
  ],
  // r25: tenis odasında bank kaldırıldı (yalnız masa tenisi masası var) —
  // masanın kısa ucunda ayakta beklenir, oturulacak mobilya yoktur.
  'l1-tennis': [
    { id: 'l1-tennis-stand-1', x: -6.75, z: -3.8, rotY: Math.PI / 2, label: 'masa tenisi masasının başında' }
  ],
});

const LABELS = Object.freeze({
  'oda:otur': 'odasında, yatağın kenarında',
  'oda:yat': 'odasında, yatakta',
  'oda:ayak': 'odasında ayakta',
  'etut:otur': 'etüt masasında',
  'etut:ayak': 'etüt salonunda ayakta',
  'yemek:ayak': 'yemekhanede, sırada',
  'koridor:otur': 'koridorda pencerenin önünde',
  'koridor:ayak': 'koridorda ayakta',
  'tenis:ayak': 'tenis odasında, masanın başında',
  'sinif:otur': '12-A’da masasında',
  'hoca:otur': 'öğretmen odasında',
  'hoca:ayak': 'öğretmen odasında ayakta',
  'hoca:yat': 'öğretmen odasında, yatakta'
});

function makeStation(roomId, spot, extra) {
  return { roomId, x: spot.x, z: spot.z, rotY: spot.rotY, ...extra };
}

/** Yatak kenarına oturma: gövde yatağın ucunda, yüzü odaya dönük. */
function sitOnBed(bed) {
  const dx = bed.approach.x - bed.seat.x;
  const dz = bed.approach.z - bed.seat.z;
  const length = Math.hypot(dx, dz) || 1;
  const edgeX = bed.seat.x + (dx / length) * 0.42;
  const edgeZ = bed.seat.z + (dz / length) * 0.42;
  const rotY = Math.atan2(-dx, -dz); // yataktan odaya dönük
  return {
    pose: 'sit',
    seat: { x: round(edgeX), z: round(edgeZ), y: bed.seat.y, rotY: round(rotY) },
    approach: bed.approach,
    face: round(Math.atan2(edgeX - bed.approach.x, edgeZ - bed.approach.z))
  };
}

function round(value) {
  return Number(value.toFixed(3));
}

function seatStation(seat, roomId, label, { pose = null } = {}) {
  return makeStation(roomId, { x: seat.approach.x, z: seat.approach.z, rotY: seat.face }, {
    pose: pose || seat.pose,
    seat: { ...seat.seat },
    seatId: seat.id,
    label
  });
}

function standingStation(spot, roomId, label) {
  return makeStation(roomId, { x: spot.x, z: spot.z, rotY: spot.rotY ?? 0 }, {
    pose: 'stand',
    seat: null,
    seatId: spot.id,
    label
  });
}

/**
 * Tek bir yer tarifini durağa çevirir.
 *
 * @param {string} place  `'oda:otur'`, `'etut:3'`, `'yemek:2'`, `'koridor:2'`, `'camasir:otur'`…
 * @param {{homeRoomId?: string, floorId?: string, bedIndex?: number, slot?: number,
 *          studyRoomId?: string, corridorId?: string, classroomId?: string}} ctx
 */
export function resolvePlace(place, ctx = {}) {
  const [kind, arg] = String(place || '').split(':');
  // r23 — referans planda 1. katta etüt salonu YOK; tek salon 2. katta (`l2-study`).
  // Çağıran eski bir kimlik verdiyse (ör. kaldırılan `l1-study`) yok sayılır.
  const studyRoomId =
    ctx.studyRoomId && ROOM_SEATS[ctx.studyRoomId] ? ctx.studyRoomId : 'l2-study';
  const corridorId = ctx.corridorId || (ctx.floorId === 'level-2' ? 'level-2-corridor' : 'level-1-corridor');

  if (kind === 'oda') {
    const roomId = ctx.homeRoomId;
    const beds = (ROOM_SEATS[roomId] || []).filter((entry) => entry.kind === 'bed');
    if (!beds.length) return null;
    const bed = beds[((ctx.bedIndex ?? ctx.slot ?? 0) + beds.length) % beds.length];
    if (arg === 'yat') return seatStation(bed, roomId, LABELS['oda:yat'], { pose: 'lie' });
    if (arg === 'ayak') {
      return makeStation(roomId, { x: bed.approach.x, z: bed.approach.z, rotY: bed.face }, {
        pose: 'stand',
        seat: null,
        seatId: `${bed.id}-ayak`,
        label: LABELS['oda:ayak']
      });
    }
    const edge = sitOnBed(bed);
    return makeStation(roomId, { x: edge.approach.x, z: edge.approach.z, rotY: edge.face }, {
      pose: 'sit',
      seat: edge.seat,
      seatId: `${bed.id}-kenar`,
      label: LABELS['oda:otur']
    });
  }

  if (kind === 'etut') {
    const seats = ROOM_SEATS[studyRoomId] || [];
    if (arg === 'ayak' || arg === 'ayak2' || !seats.length) {
      // İki ayrı ayakta durma noktası: etüt başkanı ile nöbetçi hoca üst üste binmez.
      const index = arg === 'ayak2' ? 1 : 0;
      const stand = STANDING_SPOTS[studyRoomId]?.[index] || STANDING_SPOTS[studyRoomId]?.[0];
      if (!stand) return null;
      return standingStation(stand, studyRoomId, LABELS['etut:ayak']);
    }
    const chair = seats[Math.abs(Number(arg) || 0) % seats.length];
    return seatStation(chair, studyRoomId, LABELS['etut:otur']);
  }

  if (kind === 'yemek') {
    // r22 — kahvaltı yemekhanede: tezgâhın önünde ayakta sıra. Noktalar
    // `DINING_SPOTS` (boş şerit taraması); yüz tezgâha dönük.
    if (!DINING_SPOTS.length) return null;
    const spot = DINING_SPOTS[Math.abs(Number(arg) || 0) % DINING_SPOTS.length];
    return makeStation('g-dining', { x: spot.x, z: spot.z, rotY: -Math.PI / 2 }, {
      pose: 'stand',
      seat: null,
      seatId: `g-dining-queue-${Math.abs(Number(arg) || 0) % DINING_SPOTS.length}`,
      label: LABELS['yemek:ayak']
    });
  }

  if (kind === 'koridor') {
    const spots = CORRIDOR_SPOTS[corridorId] || [];
    if (arg === 'ayak' || !spots.length) {
      const stand = STANDING_SPOTS[corridorId]?.[0];
      if (!stand) return null;
      return standingStation(stand, corridorId, LABELS['koridor:ayak']);
    }
    const spot = spots[Math.abs(Number(arg) || 0) % spots.length];
    // Pencere önünde beklerken yüzü koridora dönük; iki sıra üst üste binmesin.
    const rotY = spot.x < 0 ? Math.PI / 2 : -Math.PI / 2;
    return makeStation(corridorId, { x: spot.x, z: spot.z, rotY }, {
      pose: 'stand',
      seat: null,
      seatId: `${corridorId}-spot-${arg}`,
      label: LABELS['koridor:otur']
    });
  }

  if (kind === 'tenis') {
    const spots = STANDING_SPOTS['l1-tennis'] || [];
    if (!spots.length) return null;
    const spot = spots[Math.abs(Number(arg) || 0) % spots.length];
    return makeStation('l1-tennis', spot, {
      pose: 'stand',
      seat: null,
      seatId: spot.id,
      label: LABELS['tenis:ayak']
    });
  }

  if (kind === 'sinif') {
    const roomId = ctx.classroomId || 'l2-g12';
    const seats = ROOM_SEATS[roomId] || [];
    if (arg === 'ayak' || !seats.length) return null;
    const chair = seats[Math.abs(Number(arg) || 0) % seats.length];
    return seatStation(chair, roomId, LABELS['sinif:otur']);
  }

  if (kind === 'hoca') {
    const roomId = ctx.homeRoomId || 'l1-teacher';
    if (arg === 'ayak') {
      const stand = STANDING_SPOTS[roomId]?.[0];
      if (!stand) return null;
      return standingStation(stand, roomId, LABELS['hoca:ayak']);
    }
    const seats = ROOM_SEATS[roomId] || [];
    if (!seats.length) return null;
    if (arg === 'yat') {
      const bed = seats.find((entry) => entry.kind === 'bed');
      if (!bed) return null;
      return seatStation(bed, roomId, LABELS['hoca:yat'], { pose: 'lie' });
    }
    const chair = seats.find((entry) => entry.kind === 'chair') || seats[0];
    return seatStation(chair, roomId, LABELS['hoca:otur']);
  }

  return null;
}

/**
 * Program tablosunu (faz → yer) duraklara çevirir.
 * Eksik faz `_default`a düşer; `_default` yoksa ilk tanımlı faz kullanılır.
 */
export function buildStations(plan, ctx = {}) {
  const fallbackPlace = plan._default || ROTA_PHASES.map((phase) => plan[phase]).find(Boolean);
  const stations = {};
  for (const phase of ROTA_PHASES) {
    const place = plan[phase] || fallbackPlace;
    const resolved = resolvePlace(place, ctx);
    if (!resolved) continue;
    stations[phase] = { ...resolved, place };
  }
  const fallback = resolvePlace(fallbackPlace, ctx);
  if (fallback) stations._default = { ...fallback, place: fallbackPlace };
  return stations;
}

/** Durağın kimliği: aynı noktaya iki kez yürünmesin. */
export function stationKeyOf(station) {
  if (!station) return '';
  return `${station.roomId}:${station.x.toFixed(2)}:${station.z.toFixed(2)}`;
}
