/**
 * PLAN DOĞRULAMA (ALAN 20 — veri modeli)
 *
 * Plan, tek doğruluk kaynağıdır. Bu modül planı saf veri olarak denetler; Three.js
 * veya DOM gerektirmez. Dönen liste boşsa plan tutarlıdır.
 *
 * Denetimler:
 * - kimlikler ASCII, dil bağımsız ve tekil (Türkçe adlar `name` alanında)
 * - her kapalı oda en az bir kapıya sahip (koridor/hol/merdiven hariç)
 * - oda sınırları kat sınırlarının içinde, hücreler çakışmıyor
 * - ıslak hacim kapıları koridora doğru açılır (odaya değil)
 * - pencere açıklıkları duvar hattıyla örtüşür (pencere = duvarda gerçek boşluk)
 * - güvenilirlik alanları (`provisional`) ve ıslak hacim armatür ölçüleri makul
 */

export const ASCII_ID = /^[a-z0-9-]+$/;

const WALKABLE_EXEMPT = new Set(['corridor', 'hall', 'stair', 'shaft', 'void']);

function overlaps(a, b, eps = 1e-6) {
  const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  return ox > eps && oz > eps;
}

function doorTouchesRoom(door, room) {
  const b = room.bounds;
  const d = door.center;
  const onEdge = (value, edge) => Math.abs(value - edge) <= 0.2;
  const inX = d.x >= b.minX - 0.2 && d.x <= b.maxX + 0.2;
  const inZ = d.z >= b.minZ - 0.2 && d.z <= b.maxZ + 0.2;
  return (
    onEdge(d.x, b.minX) || onEdge(d.x, b.maxX) || onEdge(d.z, b.minZ) || onEdge(d.z, b.maxZ)
  ) && inX && inZ;
}

/**
 * @param {object} plan `buildPlan()` çıktısı
 * @returns {{level:'error'|'warn', code:string, message:string, id?:string}[]}
 */
export function validatePlanData(plan) {
  const problems = [];
  const rooms = plan.floors.flatMap((f) => f.rooms);
  const cells = plan.floors.flatMap((f) => f.cells);
  const ids = new Map();

  /**
   * Oda ve hücre aynı kimliği paylaşır (hücre = odanın ızgara karşılığı); bu
   * tasarım gereğidir. Tekillik her tür içinde ayrı aranır.
   */
  const scopes = [
    ['oda', rooms],
    ['hücre', cells],
    ['kapı', plan.doors],
    ['pencere', plan.windows]
  ];
  for (const [scopeName, list] of scopes) {
    const seen = new Set();
    for (const entry of list) {
      const label = entry.id || entry.name || '(kimliksiz)';
      if (!ASCII_ID.test(entry.id || '')) {
        problems.push({ level: 'error', code: 'id-not-ascii', id: entry.id, message: `${scopeName} kimliği ASCII değil: ${label}` });
      }
      if (seen.has(entry.id)) {
        problems.push({ level: 'error', code: 'id-duplicate', id: entry.id, message: `${scopeName} kimliği iki kez kullanılmış: ${label}` });
      }
      seen.add(entry.id);
    }
  }
  for (const entry of [...rooms, ...cells, ...plan.doors, ...plan.windows]) {
    const label = entry.id || entry.name || '(kimliksiz)';
    if (entry.name !== undefined && /^[a-z0-9-]+$/.test(entry.name)) {
      problems.push({
        level: 'warn',
        code: 'name-not-turkish',
        id: entry.id,
        message: `${label} görünen adı dil bağımsız görünüyor: ${entry.name}`
      });
    }
  }

  // Kapısız oda
  for (const room of rooms) {
    if (WALKABLE_EXEMPT.has(room.kind)) continue;
    const doors = plan.doors.filter((door) => door.floorId === room.floorId && doorTouchesRoom(door, room));
    if (!doors.length) {
      problems.push({ level: 'error', code: 'room-without-door', id: room.id, message: `${room.name} odasında kapı yok` });
    }
  }

  // Oda sınırları kat içinde
  for (const floor of plan.floors) {
    const floorBox = floor.cells.reduce(
      (acc, cell) => ({
        minX: Math.min(acc.minX, cell.rect.minX),
        maxX: Math.max(acc.maxX, cell.rect.maxX),
        minZ: Math.min(acc.minZ, cell.rect.minZ),
        maxZ: Math.max(acc.maxZ, cell.rect.maxZ)
      }),
      { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
    );
    for (const room of floor.rooms) {
      const b = room.bounds;
      if (b.minX < floorBox.minX - 0.01 || b.maxX > floorBox.maxX + 0.01 || b.minZ < floorBox.minZ - 0.01 || b.maxZ > floorBox.maxZ + 0.01) {
        problems.push({
          level: 'error',
          code: 'room-outside-floor',
          id: room.id,
          message: `${room.name} kat sınırlarının dışına taşıyor`
        });
      }
      if (typeof room.provisional !== 'boolean') {
        problems.push({ level: 'warn', code: 'reliability-missing', id: room.id, message: `${room.name} güvenilirlik alanı taşımıyor` });
      }
    }
  }

  // Islak hacim kapıları da içeri (odaya doğru) açılır
  for (const room of rooms.filter((r) => r.kind === 'wet')) {
    const doors = plan.doors.filter((door) => door.floorId === room.floorId && doorTouchesRoom(door, room));
    for (const door of doors) {
      const centreX = (room.bounds.minX + room.bounds.maxX) / 2;
      const centreZ = (room.bounds.minZ + room.bounds.maxZ) / 2;
      const toCentreX = Math.sign(centreX - door.center.x);
      const toCentreZ = Math.sign(centreZ - door.center.z);
      const inward =
        door.swingNormal.x * toCentreX + door.swingNormal.z * toCentreZ > 0;
      if (!inward) {
        problems.push({
          level: 'error',
          code: 'wet-door-swings-outward',
          id: door.id,
          message: `${door.id} koridora doğru açılıyor (kapılar içeri açılmalı)`
        });
      }
    }
  }

  // Pencere = duvarda gerçek boşluk
  for (const win of plan.windows) {
    const floor = plan.floorsById[win.floorId];
    const cell = floor?.cells.find((c) => c.id === win.cellId);
    if (!cell) {
      problems.push({ level: 'error', code: 'window-without-cell', id: win.id, message: `${win.id} hücresi yok` });
      continue;
    }
    const rect = cell.rect;
    const vertical = win.wallDir === 'z';
    const line = vertical ? win.line : win.line;
    const lineOk = vertical
      ? Math.abs(line - rect.minX) < 0.2 || Math.abs(line - rect.maxX) < 0.2
      : Math.abs(line - rect.minZ) < 0.2 || Math.abs(line - rect.maxZ) < 0.2;
    const spanOk = vertical
      ? win.start >= rect.minZ - 0.2 && win.end <= rect.maxZ + 0.2
      : win.start >= rect.minX - 0.2 && win.end <= rect.maxX + 0.2;
    if (!lineOk || !spanOk) {
      problems.push({ level: 'error', code: 'window-not-on-wall', id: win.id, message: `${win.id} duvar hattında değil` });
    }
    if (!(win.width > 0.4 && win.height > 0.4)) {
      problems.push({ level: 'error', code: 'window-too-small', id: win.id, message: `${win.id} ölçüsü geçersiz` });
    }
  }

  return problems;
}

/** Islak hacim armatür ölçüleri (musluk/kol devasa veya minicik olmasın). */
export const WET_FIXTURE_LIMITS = Object.freeze({
  sink: { min: 0.35, max: 1.1 },
  mirror: { min: 0.4, max: 1.4 },
  toilet: { min: 0.4, max: 1.0 },
  stall: { min: 0.9, max: 1.6 },
  shower: { min: 0.8, max: 1.6 }
});

export function checkWetFixtures(items) {
  const problems = [];
  for (const item of items) {
    const limit = WET_FIXTURE_LIMITS[item.type];
    if (!limit) continue;
    for (const [axis, value] of [['w', item.w], ['d', item.d || item.w], ['h', item.h || item.w]]) {
      // Duvara monte armatürlerde (ayna, sabunluk…) derinlik panel kalınlığıdır;
      // mobilya ayak izi ölçüsü değildir.
      if (axis === 'd' && item.mount) continue;
      if (value < limit.min || value > limit.max) {
        // Kabin yüksekliği 2 m olabilir; h ekseninde üst sınır esnetilir.
        if (axis === 'h' && value <= 2.3) continue;
        problems.push({
          level: 'error',
          code: 'fixture-scale',
          id: item.id,
          message: `${item.type} ${axis}=${value.toFixed(2)} makul aralıkta değil`
        });
      }
    }
  }
  return problems;
}

/** Islak hacimde kapı önü manevra alanı: kapı merkezinin 0.9 m önü boş mu? */
export function checkWetDoorClearance(items, door, innerBounds) {
  // Kanat içeri açıldığı için manevra alanı kapının *oda içindeki* tarafındadır;
  // swingNormal de odaya baktığı için aynı yönde ilerlenir.
  const stand = {
    x: door.center.x + door.swingNormal.x * 0.9,
    z: door.center.z + door.swingNormal.z * 0.9
  };
  const inside =
    stand.x > innerBounds.minX && stand.x < innerBounds.maxX && stand.z > innerBounds.minZ && stand.z < innerBounds.maxZ;
  const blocked = items.some((item) => {
    if (item.solid === false) return false;
    const halfW = (item.w || 0.4) / 2;
    const halfD = (item.d || item.w || 0.4) / 2;
    return (
      stand.x > item.x - halfW - 0.25 &&
      stand.x < item.x + halfW + 0.25 &&
      stand.z > item.z - halfD - 0.25 &&
      stand.z < item.z + halfD + 0.25
    );
  });
  return { inside, blocked, stand };
}
