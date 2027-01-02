/**
 * DOLAŞIM ALANI (ALAN 05) — yürünebilirlik ızgarası ve erişilebilirlik.
 *
 * Amaç: "oyuncu girişten her merdivene ve her odanın kapısına takılmadan ulaşır"
 * kabul kriterini tarayıcı olmadan, saf kodla kanıtlamak.
 *
 * Yöntem: katın hücre dikdörtgenleri tabanı verir. Duvar segmentleri kalınlıkları ve
 * oyuncu yarıçapı kadar pay ile bandı kapatır; kapı/pencere açıklıkları bandı keser.
 * Kalan hücrelerde 4 komşulu taşkın doldurma (flood fill) yapılır.
 *
 * Bu modül Three.js veya DOM kullanmaz; birim testte doğrudan çağrılır.
 */

const DEFAULT_CELL = 0.2;

function rectContains(rect, x, z) {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

/**
 * Duvarların kapattığı bantları hesaplar.
 * `dir === 'x'` duvar X ekseni boyunca uzanır (z = line sabit).
 */
function wallBands(plan, floorId) {
  const bands = [];
  for (const wall of plan.walls) {
    if (wall.floorId !== floorId) continue;
    const half = (wall.thickness ?? 0.12) / 2;
    bands.push({
      dir: wall.dir,
      line: wall.line,
      start: Math.min(wall.start, wall.end),
      end: Math.max(wall.start, wall.end),
      half,
      openings: (wall.openings || []).map((o) => ({
        start: Math.min(o.start, o.end),
        end: Math.max(o.start, o.end)
      }))
    });
  }
  return bands;
}

function arrayIndex(field, x, z) {
  const cx = Math.floor((x - field.bounds.minX) / field.cell);
  const cz = Math.floor((z - field.bounds.minZ) / field.cell);
  if (cx < 0 || cz < 0 || cx >= field.cols || cz >= field.rows) return -1;
  return cz * field.cols + cx;
}

export function cellCenter(field, index) {
  const cx = index % field.cols;
  const cz = Math.floor(index / field.cols);
  return {
    x: field.bounds.minX + (cx + 0.5) * field.cell,
    z: field.bounds.minZ + (cz + 0.5) * field.cell
  };
}

/**
 * Bir kat için yürünebilirlik ızgarası üretir.
 * @param {object} plan `buildPlan()` çıktısı
 * @param {string} floorId kat kimliği
 * @param {{cell?: number, clearance?: number}} options
 */
export function createWalkField(plan, floorId, options = {}) {
  const floor = plan.floorsById?.[floorId] ?? plan.floors.find((f) => f.id === floorId);
  if (!floor) return null;
  const cell = options.cell ?? DEFAULT_CELL;
  const clearance = options.clearance ?? 0.28; // oyuncu kapsülü yarıçapı + emniyet

  const bounds = {
    minX: plan.site.xMin,
    maxX: plan.site.xMax,
    minZ: plan.site.zMin,
    maxZ: plan.site.zMax
  };
  const cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
  const floorRects = floor.cells.map((c) => c.rect).filter(Boolean);
  const bands = wallBands(plan, floorId);
  const blocked = new Uint8Array(cols * rows);

  const field = { floorId, floor, bounds, cell, cols, rows, blocked, clearance, floorRects, bands };

  for (let cz = 0; cz < rows; cz += 1) {
    for (let cx = 0; cx < cols; cx += 1) {
      const x = bounds.minX + (cx + 0.5) * cell;
      const z = bounds.minZ + (cz + 0.5) * cell;
      blocked[cz * cols + cx] = isBlocked(field, x, z) ? 1 : 0;
    }
  }
  return field;
}

export function isBlocked(field, x, z) {
  if (!field.floorRects.some((r) => rectContains(r, x, z))) return true;
  for (const band of field.bands) {
    const across = band.dir === 'x' ? z : x;
    if (Math.abs(across - band.line) > band.half + field.clearance) continue;
    const along = band.dir === 'x' ? x : z;
    if (along < band.start - field.clearance || along > band.end + field.clearance) continue;
    const inOpening = band.openings.some(
      (o) => along >= o.start - field.clearance * 0.5 && along <= o.end + field.clearance * 0.5
    );
    if (!inOpening) return true;
  }
  return false;
}

export function walkableAt(field, x, z) {
  const index = arrayIndex(field, x, z);
  if (index < 0) return false;
  return field.blocked[index] === 0;
}

/** En yakın yürünebilir hücreyi bulur (kapı eşiği gibi sınır noktaları için). */
export function nearestWalkable(field, x, z, maxRadius = 1.2) {
  if (walkableAt(field, x, z)) return { x, z, distance: 0 };
  const step = field.cell;
  for (let r = step; r <= maxRadius; r += step) {
    const samples = [];
    const count = Math.max(8, Math.round((2 * Math.PI * r) / (step * 0.9)));
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (walkableAt(field, px, pz)) samples.push({ x: px, z: pz, distance: r });
    }
    if (samples.length) return samples[0];
  }
  return null;
}

/** Verilen noktadan taşkın doldurma; ulaşılan hücre maskesi döner. */
export function floodFrom(field, point) {
  const visited = new Uint8Array(field.cols * field.rows);
  const start = nearestWalkable(field, point.x, point.z);
  if (!start) return { visited, start: null, count: 0 };
  const startIndex = arrayIndex(field, start.x, start.z);
  if (startIndex < 0) return { visited, start: null, count: 0 };
  const queue = [startIndex];
  visited[startIndex] = 1;
  let count = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const cx = index % field.cols;
    const cz = Math.floor(index / field.cols);
    const neighbours = [
      cx > 0 ? index - 1 : -1,
      cx < field.cols - 1 ? index + 1 : -1,
      cz > 0 ? index - field.cols : -1,
      cz < field.rows - 1 ? index + field.cols : -1
    ];
    for (const next of neighbours) {
      if (next < 0 || visited[next] || field.blocked[next]) continue;
      visited[next] = 1;
      count += 1;
      queue.push(next);
    }
  }
  return { visited, start, count };
}

/** İki nokta arasında yürüyerek erişim var mı? */
export function canReach(field, from, to) {
  const target = nearestWalkable(field, to.x, to.z);
  if (!target) return { reachable: false, reason: 'hedef noktada yürünebilir hücre yok' };
  const { visited } = floodFrom(field, from);
  const index = arrayIndex(field, target.x, target.z);
  if (index < 0 || !visited[index]) return { reachable: false, reason: 'taşkın doldurma hedefe ulaşmadı' };
  return { reachable: true, target };
}

/** Kattaki ana giriş/çıkış noktaları: merdiven inişleri, merdiven çıkışları, dış kapı. */
export function floorPortals(plan, floorId) {
  const portals = [];
  for (const stair of plan.stairs) {
    if (stair.lowerFloor === floorId) {
      const well = stair.well;
      portals.push({
        id: `${stair.id}-bottom`,
        kind: 'stair-bottom',
        x: (well.minX + well.maxX) / 2,
        z: well.maxZ - 0.8
      });
    }
    if (stair.upperFloor === floorId) {
      const well = stair.well;
      portals.push({
        id: `${stair.id}-top`,
        kind: 'stair-top',
        x: (well.minX + well.maxX) / 2,
        z: well.minZ + 0.8
      });
    }
  }
  for (const door of plan.doors) {
    if (door.floorId === floorId && door.exterior) {
      portals.push({ id: door.id, kind: 'entrance', x: door.center.x, z: door.center.z });
    }
  }
  return portals;
}

/**
 * Kat erişim raporu: bir başlangıç noktasından hangi portallara ve oda kapılarına
 * yürüyerek ulaşılabildiğini döndürür.
 */
export function auditFloorAccess(plan, floorId, from) {
  const field = createWalkField(plan, floorId);
  if (!field) return { field: null, problems: [`kat bulunamadı: ${floorId}`], unreachable: [] };
  const portals = floorPortals(plan, floorId);
  const start = from || portals[0] || { x: plan.site.xMin + 1, z: plan.site.zMin + 1 };
  const { visited } = floodFrom(field, start);
  const unreachable = [];

  const check = (id, point) => {
    const target = nearestWalkable(field, point.x, point.z);
    const index = target ? arrayIndex(field, target.x, target.z) : -1;
    if (index < 0 || !visited[index]) unreachable.push({ id, x: point.x, z: point.z });
  };

  for (const portal of portals) check(portal.id, portal);
  for (const door of plan.doors) {
    if (door.floorId !== floorId) continue;
    if (door.type === 'passage') continue; // açık geçiş, kapı kanadı yok
    check(door.id, door.center);
  }

  const problems = [];
  if (!field.floorRects.length) problems.push(`${floorId}: kat hücresi yok`);
  if (!portals.length) problems.push(`${floorId}: giriş/merdiven portalı yok`);
  return { field, start, portals, visited, unreachable, problems };
}
