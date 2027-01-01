/**
 * PLAN ÜRETİCİ — hücre verisinden duvar, açıklık, döşeme ve merdiven geometrisi.
 *
 * Saf JavaScript: Three.js, DOM veya tarayıcı API'si kullanmaz.
 * Görsel mesh, collider, HUD alanı ve testler aynı plan çıktısını kullanır.
 */

import { BUILDING } from '../config.js';
import BUILDING_DATA from '../data/building.js';
import { SUB_AREAS, validateFloors } from '../data/floors.js';
import {
  clamp,
  EPSILON,
  intersectRects,
  nearlyEqual,
  pointInRect,
  rectArea,
  subtractRects
} from '../core/math.js';

const ROUND = 1000;

function key(value) {
  return Math.round(value * ROUND) / ROUND;
}

function wallKey(dir, line) {
  return `${dir}|${key(line)}`;
}

function normalizeCell(cell) {
  const r = cell.rect;
  return {
    id: cell.id,
    kind: cell.kind || 'room',
    roomId: cell.roomId ?? null,
    rect: { minX: r.minX, minZ: r.minZ, maxX: r.maxX, maxZ: r.maxZ },
    area: rectArea(r)
  };
}

/**
 * Verilen noktayı içeren hücreyi döndürür. Sınırlar kesin değil, toleranslıdır.
 */
export function findCellAt(cells, x, z, inset = 0) {
  for (const cell of cells) {
    if (pointInRect(x, z, cell.rect.minX, cell.rect.minZ, cell.rect.maxX, cell.rect.maxZ, inset)) {
      return cell;
    }
  }
  return null;
}

/**
 * Duvarları hücre sınırlarından türetir. Aynı çizgi üzerindeki tüm kenarlar
 * birleştirilir; iki yanında hücre olan bölüm iç duvar, tek yanında hücre olan
 * bölüm dış duvardır. Böylece çakışan/çift duvar üretilmez.
 */
function deriveWallRuns(cells) {
  const lines = new Map();

  const addBreak = (dir, line, value) => {
    const k = wallKey(dir, line);
    let entry = lines.get(k);
    if (!entry) {
      entry = { dir, line, points: new Set() };
      lines.set(k, entry);
    }
    entry.points.add(key(value));
  };

  for (const cell of cells) {
    const { minX, minZ, maxX, maxZ } = cell.rect;
    addBreak('x', minZ, minX);
    addBreak('x', minZ, maxX);
    addBreak('x', maxZ, minX);
    addBreak('x', maxZ, maxX);
    addBreak('z', minX, minZ);
    addBreak('z', minX, maxZ);
    addBreak('z', maxX, minZ);
    addBreak('z', maxX, maxZ);
  }

  const runs = [];
  for (const entry of lines.values()) {
    const points = [...entry.points].sort((a, b) => a - b);
    let current = null;
    for (let i = 0; i < points.length - 1; i += 1) {
      const start = points[i];
      const end = points[i + 1];
      if (end - start <= EPSILON) continue;
      const mid = (start + end) / 2;
      const half = 0.07;
      // Duvar yalnızca *iki farklı hücre* arasında doğar. Aynı hücrenin iki tarafını
      // birleştiren çizgi (ör. koridorun ortasından geçen oda bölme çizgisi) duvar
      // üretmez; aksi hâlde koridor her oda sınırında boydan boya kapanır (ALAN 05).
      const a = entry.dir === 'x' ? findCellAt(cells, mid, entry.line - half) : findCellAt(cells, entry.line - half, mid);
      const b = entry.dir === 'x' ? findCellAt(cells, mid, entry.line + half) : findCellAt(cells, entry.line + half, mid);
      const sameCell = a && b && a.id === b.id;
      if ((!a && !b) || sameCell) {
        current = null;
        continue;
      }
      const exterior = !a || !b;
      const thickness = exterior ? BUILDING.wallThickness.exterior : BUILDING.wallThickness.interior;
      if (current && current.exterior === exterior && nearlyEqual(current.end, start)) {
        current.end = end;
      } else {
        current = { dir: entry.dir, line: entry.line, start, end, exterior, thickness };
        runs.push(current);
      }
    }
  }

  runs.sort((a, b) => (a.dir === b.dir ? a.line - b.line || a.start - b.start : a.dir < b.dir ? -1 : 1));
  return runs.map((run, index) => ({
    id: `wall-${index}`,
    ...run,
    openings: []
  }));
}

function cellById(cells, id) {
  const cell = cells.find((entry) => entry.id === id);
  if (!cell) throw new Error(`Bilinmeyen hücre: ${id}`);
  return cell;
}

function sharedEdge(a, b, doorId) {
  const tol = 1e-4;
  const xOverlap = Math.min(a.rect.maxX, b.rect.maxX) - Math.max(a.rect.minX, b.rect.minX);
  const zOverlap = Math.min(a.rect.maxZ, b.rect.maxZ) - Math.max(a.rect.minZ, b.rect.minZ);

  if (xOverlap > tol && nearlyEqual(a.rect.maxZ, b.rect.minZ, 1e-3)) {
    return { dir: 'x', line: a.rect.maxZ, start: Math.max(a.rect.minX, b.rect.minX), end: Math.min(a.rect.maxX, b.rect.maxX) };
  }
  if (xOverlap > tol && nearlyEqual(a.rect.minZ, b.rect.maxZ, 1e-3)) {
    return { dir: 'x', line: a.rect.minZ, start: Math.max(a.rect.minX, b.rect.minX), end: Math.min(a.rect.maxX, b.rect.maxX) };
  }
  if (zOverlap > tol && nearlyEqual(a.rect.maxX, b.rect.minX, 1e-3)) {
    return { dir: 'z', line: a.rect.maxX, start: Math.max(a.rect.minZ, b.rect.minZ), end: Math.min(a.rect.maxZ, b.rect.maxZ) };
  }
  if (zOverlap > tol && nearlyEqual(a.rect.minX, b.rect.maxX, 1e-3)) {
    return { dir: 'z', line: a.rect.minX, start: Math.max(a.rect.minZ, b.rect.minZ), end: Math.min(a.rect.maxZ, b.rect.maxZ) };
  }
  throw new Error(`${doorId}: ${a.id} ve ${b.id} ortak kenar paylaşmıyor`);
}

function normalInto(target, source, dir) {
  const tc = { x: (target.rect.minX + target.rect.maxX) / 2, z: (target.rect.minZ + target.rect.maxZ) / 2 };
  const sc = { x: (source.rect.minX + source.rect.maxX) / 2, z: (source.rect.minZ + source.rect.maxZ) / 2 };
  if (dir === 'x') return tc.z < sc.z ? { x: 0, z: -1 } : { x: 0, z: 1 };
  return tc.x < sc.x ? { x: -1, z: 0 } : { x: 1, z: 0 };
}

function sideEdge(cell, side) {
  const { minX, minZ, maxX, maxZ } = cell.rect;
  switch (side) {
    case 'north':
      return { dir: 'x', line: minZ, start: minX, end: maxX, normal: { x: 0, z: 1 } };
    case 'south':
      return { dir: 'x', line: maxZ, start: minX, end: maxX, normal: { x: 0, z: -1 } };
    case 'west':
      return { dir: 'z', line: minX, start: minZ, end: maxZ, normal: { x: 1, z: 0 } };
    case 'east':
      return { dir: 'z', line: maxX, start: minZ, end: maxZ, normal: { x: -1, z: 0 } };
    default:
      throw new Error(`Bilinmeyen cephe: ${side}`);
  }
}

function makeOpening({ id, kind, edge, at, width, sill, header, meta }) {
  const span = edge.end - edge.start;
  const center = edge.start + span * clamp(at, 0, 1);
  const start = center - width / 2;
  const end = center + width / 2;
  const margin = kind === 'passage' ? 0 : 0.03;
  if (start < edge.start + margin - 1e-6 || end > edge.end - margin + 1e-6) {
    throw new Error(`${id}: açıklık duvar parçasına sığmıyor (${start.toFixed(3)}..${end.toFixed(3)} / ${edge.start}..${edge.end})`);
  }
  return {
    id,
    kind,
    dir: edge.dir,
    line: edge.line,
    start,
    end,
    sill: sill || 0,
    header,
    meta: meta || null
  };
}

function attachOpenings(walls, openings, floorId) {
  for (const opening of openings) {
    const candidates = walls.filter(
      (wall) =>
        wall.dir === opening.dir &&
        nearlyEqual(wall.line, opening.line, 1e-3) &&
        opening.start >= wall.start - 1e-4 &&
        opening.end <= wall.end + 1e-4
    );
    if (candidates.length === 0) {
      throw new Error(`${floorId}/${opening.id}: açıklık için duvar parçası bulunamadı`);
    }
    const wall = candidates.reduce((best, entry) =>
      entry.end - entry.start > best.end - best.start ? entry : best
    );
    if (wall.openings.some((other) => opening.start < other.end - 1e-4 && opening.end > other.start + 1e-4)) {
      throw new Error(`${floorId}/${opening.id}: aynı duvarda açıklık çakışması`);
    }
    wall.openings.push(opening);
  }
  for (const wall of walls) {
    wall.openings.sort((a, b) => a.start - b.start);
  }
}

function buildFloorPlan(floorData, allFloors) {
  const cells = floorData.cells.map(normalizeCell);
  const rooms = floorData.rooms.map((room) => {
    const roomCells = room.cells.map((id) => cellById(cells, id));
    return {
      ...room,
      rects: roomCells.map((cell) => cell.rect),
      bounds: roomCells.reduce(
        (acc, cell) => ({
          minX: Math.min(acc.minX, cell.rect.minX),
          minY: floorData.elevation,
          minZ: Math.min(acc.minZ, cell.rect.minZ),
          maxX: Math.max(acc.maxX, cell.rect.maxX),
          maxY: floorData.elevation + floorData.height,
          maxZ: Math.max(acc.maxZ, cell.rect.maxZ)
        }),
        { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity }
      )
    };
  });
  const roomsById = new Map(rooms.map((room) => [room.id, room]));
  for (const cell of cells) {
    if (cell.roomId && !roomsById.has(cell.roomId)) {
      throw new Error(`${floorData.id}/${cell.id}: tanımsız oda ${cell.roomId}`);
    }
  }

  const walls = deriveWallRuns(cells);
  const openings = [];
  const doors = [];

  // KULLANICI KURALI (r20): `passages` doğrudan açık geçiş listesidir. Seviye
  // üreticisi bunları zaten `doors` içine katıyor; zemin kat gibi elle yazılan
  // katlarda ise ayrı durur. İkisini tek listede birleştir (id'ye göre tekille).
  const doorEntries = [...(floorData.doors || [])];
  const seenDoorIds = new Set(doorEntries.map((entry) => entry.id));
  for (const passage of floorData.passages || []) {
    if (seenDoorIds.has(passage.id)) continue;
    seenDoorIds.add(passage.id);
    doorEntries.push({ ...passage, type: 'passage', height: passage.height ?? 2.45 });
  }

  for (const door of doorEntries) {
    let edge;
    let swingNormal;
    let wallThickness = BUILDING.wallThickness.interior;
    let exterior = false;

    if (door.exterior || door.cell) {
      const cell = cellById(cells, door.cell);
      edge = sideEdge(cell, door.side);
      swingNormal = edge.normal;
      exterior = true;
      wallThickness = BUILDING.wallThickness.exterior;
    } else {
      const a = cellById(cells, door.a);
      const b = cellById(cells, door.b);
      edge = sharedEdge(a, b, door.id);
      swingNormal = door.swing === 'a' ? normalInto(a, b, edge.dir) : normalInto(b, a, edge.dir);
      wallThickness = BUILDING.wallThickness.interior;
    }

    const width = door.width;
    const height = clamp(door.height ?? BUILDING.doorHeight, 1.6, BUILDING.floorHeight - 0.2);
    const opening = makeOpening({
      id: `${floorData.id}/${door.id}`,
      kind: door.type === 'passage' ? 'passage' : 'door',
      edge,
      at: door.at ?? 0.5,
      width,
      sill: 0,
      header: height,
      meta: { doorId: door.id }
    });
    openings.push(opening);

    const center = (opening.start + opening.end) / 2;
    const axisPoint = (along) =>
      edge.dir === 'x' ? { x: along, z: edge.line } : { x: edge.line, z: along };

    if (door.type === 'passage') {
      doors.push({
        id: door.id,
        floorId: floorData.id,
        type: 'passage',
        label: '',
        width,
        height,
        wallDir: edge.dir,
        line: edge.line,
        wallThickness,
        openingStart: opening.start,
        openingEnd: opening.end,
        center: axisPoint(center),
        swingNormal,
        exterior,
        leaves: [],
        glass: false
      });
      continue;
    }

    const leafGap = 0.012;
    const double = door.type === 'double';
    const leaves = [];
    const leafWidth = (double ? width / 2 : width) - leafGap;

    const dirVector = edge.dir === 'x' ? { x: 1, z: 0 } : { x: 0, z: 1 };
    const hingeAtStart = door.hinge !== 'end';

    if (double) {
      const hingeA = axisPoint(opening.start + 0.008);
      const hingeB = axisPoint(opening.end - 0.008);
      leaves.push({ hinge: hingeA, dir: dirVector, width: leafWidth });
      leaves.push({ hinge: hingeB, dir: { x: -dirVector.x, z: -dirVector.z }, width: leafWidth });
    } else {
      const hinge = hingeAtStart ? axisPoint(opening.start + 0.008) : axisPoint(opening.end - 0.008);
      leaves.push({
        hinge,
        dir: hingeAtStart ? dirVector : { x: -dirVector.x, z: -dirVector.z },
        width: leafWidth
      });
    }

    doors.push({
      id: door.id,
      floorId: floorData.id,
      type: door.type,
      label: door.label || '',
      width,
      height,
      wallDir: edge.dir,
      line: edge.line,
      wallThickness,
      openingStart: opening.start,
      openingEnd: opening.end,
      center: axisPoint(center),
      swingNormal,
      exterior,
      glass: Boolean(door.glass),
      leaves
    });
  }

  const windows = [];
  for (const win of floorData.windows) {
    const cell = cellById(cells, win.cell);
    const edge = sideEdge(cell, win.side);
    const width = clamp(win.width, 0.6, 4);
    const sill = clamp(win.sill ?? BUILDING.window.sill, 0, 2.4);
    const height = clamp(win.height ?? BUILDING.window.height, 0.4, BUILDING.floorHeight - sill - 0.3);
    const header = sill + height;
    const opening = makeOpening({
      id: `${floorData.id}/${win.id}`,
      kind: 'window',
      edge,
      at: win.at ?? 0.5,
      width,
      sill,
      header,
      meta: { windowId: win.id }
    });
    openings.push(opening);
    windows.push({
      id: win.id,
      floorId: floorData.id,
      cellId: cell.id,
      side: win.side,
      wallDir: edge.dir,
      line: edge.line,
      start: opening.start,
      end: opening.end,
      width,
      sill,
      height,
      center: edge.dir === 'x'
        ? { x: (opening.start + opening.end) / 2, z: edge.line }
        : { x: edge.line, z: (opening.start + opening.end) / 2 },
      normal: edge.normal
    });
  }

  attachOpenings(walls, openings, floorData.id);

  const holes = (floorData.holes || []).map((hole) => hole.rect);
  const slabs = [];
  for (const cell of cells) {
    const pieces = subtractRects(cell.rect, holes);
    const room = cell.roomId ? roomsById.get(cell.roomId) : null;
    for (const piece of pieces) {
      slabs.push({
        cellId: cell.id,
        roomId: cell.roomId,
        kind: cell.kind,
        floorMaterial: floorMaterialFor(cell, room),
        rect: piece
      });
    }
  }

  return {
    id: floorData.id,
    label: floorData.label,
    shortLabel: floorData.shortLabel,
    elevation: floorData.elevation,
    height: floorData.height,
    description: floorData.description,
    cells,
    rooms,
    roomsById,
    walls: walls.map((wall) => ({
      ...wall,
      floorId: floorData.id,
      elevation: floorData.elevation,
      height: floorData.height
    })),
    slabs,
    holes,
    doors,
    windows
  };
}

function floorMaterialFor(cell, room) {
  if (cell.kind === 'wet' || room?.kind === 'wet') return 'tile';
  if (cell.kind === 'stair') return 'stone';
  if (cell.kind === 'corridor' || cell.kind === 'hall') return 'terrazzo';
  if (cell.kind === 'sealed') return 'concrete';
  return 'vinyl';
}

/**
 * Merdiven geometrisi. U dönüşlü (iki kollu) sabit merdiven:
 * güney sahanlık şeridi → doğu kolu yukarı (kuzeye) → kuzey sahanlığı →
 * batı kolu yukarı (güneye) → üst kat şeridi.
 */
export function buildStair(stair, floorsById) {
  const lower = floorsById[stair.lowerFloor];
  const upper = floorsById[stair.upperFloor];
  if (!lower || !upper) throw new Error(`${stair.id}: kat bulunamadı`);

  const wellCell = upper.cells.find((cell) => cell.id === stair.upperWellCell);
  if (!wellCell) throw new Error(`${stair.id}: ${stair.upperWellCell} hücresi bulunamadı`);
  const well = wellCell.rect;

  const inset = 0.18;
  const inner = {
    minX: well.minX + inset,
    maxX: well.maxX - inset,
    minZ: well.minZ + inset,
    maxZ: well.maxZ - inset
  };
  const stripDepth = BUILDING.stair.stripDepth;
  const landingDepth = BUILDING.stair.landingDepth;
  const parapetThickness = BUILDING.stair.parapetThickness;

  const stripZ = inner.maxZ - stripDepth;
  const landingEndZ = inner.minZ + landingDepth;
  if (stripZ - landingEndZ < 1.2) throw new Error(`${stair.id}: merdiven derinliği yetersiz`);

  const totalRise = upper.elevation - lower.elevation;
  const stepCount = BUILDING.stair.riseCount;
  const riser = totalRise / stepCount;
  const halfSteps = stepCount / 2;
  if (!Number.isInteger(halfSteps)) throw new Error(`${stair.id}: basamak sayısı çift olmalı`);

  const midway = inner.minX + (inner.maxX - inner.minX) / 2;
  const flightWidth = (inner.maxX - inner.minX - parapetThickness) / 2;
  const parapetMinX = midway - parapetThickness / 2;
  const parapetMaxX = midway + parapetThickness / 2;
  const eastFlight = { minX: parapetMaxX, maxX: parapetMaxX + flightWidth };
  const westFlight = { minX: parapetMinX - flightWidth, maxX: parapetMinX };

  const runLength = stripZ - landingEndZ;
  const tread = runLength / halfSteps;
  const parapetHeight = totalRise;

  const steps = [];
  for (let i = 1; i <= halfSteps; i += 1) {
    const top = lower.elevation + riser * i;
    steps.push({
      flight: 'east',
      index: i,
      topY: top,
      rect: {
        minX: eastFlight.minX,
        maxX: eastFlight.maxX,
        minZ: stripZ - tread * i,
        maxZ: stripZ - tread * (i - 1)
      }
    });
  }
  for (let j = 1; j <= halfSteps; j += 1) {
    const top = lower.elevation + riser * (halfSteps + j);
    steps.push({
      flight: 'west',
      index: j,
      topY: top,
      rect: {
        minX: westFlight.minX,
        maxX: westFlight.maxX,
        minZ: landingEndZ + tread * (j - 1),
        maxZ: landingEndZ + tread * j
      }
    });
  }

  const landing = {
    topY: lower.elevation + riser * halfSteps,
    rect: {
      minX: inner.minX,
      maxX: inner.maxX,
      minZ: inner.minZ,
      maxZ: landingEndZ
    }
  };

  const strip = {
    topY: lower.elevation,
    rect: {
      minX: inner.minX,
      maxX: inner.maxX,
      minZ: stripZ,
      maxZ: inner.maxZ
    }
  };

  return {
    ...stair,
    well,
    inner,
    lowerElevation: lower.elevation,
    upperElevation: upper.elevation,
    totalRise,
    stepCount,
    halfSteps,
    riser,
    tread,
    runLength,
    flightWidth,
    eastFlight,
    westFlight,
    parapet: {
      rect: { minX: parapetMinX, maxX: parapetMaxX, minZ: landingEndZ, maxZ: stripZ },
      topY: lower.elevation + parapetHeight
    },
    steps,
    landing,
    strip,
    maxStepRise: riser
  };
}

export function analyzeCoverage(rects) {
  const xs = [...new Set(rects.flatMap((r) => [r.minX, r.maxX]))].sort((a, b) => a - b);
  const zs = [...new Set(rects.flatMap((r) => [r.minZ, r.maxZ]))].sort((a, b) => a - b);
  let covered = 0;
  let overlap = 0;
  for (let i = 0; i < xs.length - 1; i += 1) {
    for (let j = 0; j < zs.length - 1; j += 1) {
      const w = xs[i + 1] - xs[i];
      const h = zs[j + 1] - zs[j];
      if (w <= EPSILON || h <= EPSILON) continue;
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cz = (zs[j] + zs[j + 1]) / 2;
      let count = 0;
      for (const r of rects) {
        if (cx > r.minX && cx < r.maxX && cz > r.minZ && cz < r.maxZ) count += 1;
      }
      if (count >= 1) covered += w * h;
      if (count >= 2) overlap += w * h;
    }
  }
  return { covered, overlap, total: rects.reduce((sum, r) => sum + rectArea(r), 0) };
}


/**
 * KUYU AĞZI KORKULUKLARI — delik kenarında korunmasız düşme varsa korkuluk üretir.
 *
 * Yöntem: her katın her deliğinin güney kenarı boyunca 0.4 m aralıkla örnek alınır.
 * Deliğin hemen kuzeyindeki en yüksek basamak/zemin yüzeyi kat kotundan 0.35 m'den
 * fazla aşağıdaysa o aralık için korkuluk gerekir. Basamaklar dolu olduğu yerde
 * (ör. üst katın ilk basamağı kata eşitse) korkuluk eklenmez.
 */
function computeHoleGuards(floors, stairs) {
  const steps = [];
  for (const stair of stairs) {
    for (const step of stair.steps) steps.push({ rect: step.rect, top: step.topY });
  }
  const guards = [];
  const sampleZ = 0.12;
  const sampleX = 0.4;

  for (const floor of floors) {
    for (const hole of floor.holes) {
      if (hole.maxZ <= hole.minZ) continue;
      // Yalnızca güney (dolaşım tarafı) kenarı korunur; kuzey kenarı bina duvarıdır.
      const edgeZ = hole.maxZ;
      const probeZ = edgeZ - sampleZ;
      let runStart = null;
      let runEnd = null;

      const flushCheck = (x) => {
        let best = -Infinity;
        for (const step of steps) {
          if (x < step.rect.minX || x > step.rect.maxX) continue;
          if (probeZ < step.rect.minZ || probeZ > step.rect.maxZ) continue;
          if (step.top > best) best = step.top;
        }
        return best;
      };

      const closedAt = [];
      for (let x = hole.minX + sampleX / 2; x <= hole.maxX - sampleX / 2; x += sampleX) {
        const surface = flushCheck(x);
        const drop = floor.elevation - surface;
        const needsGuard = !Number.isFinite(surface) ? false : drop > 0.35;
        closedAt.push({ x, needsGuard });
      }

      for (const sample of closedAt) {
        if (!sample.needsGuard) continue;
        if (runStart === null) {
          runStart = sample.x - sampleX / 2;
          runEnd = sample.x + sampleX / 2;
        } else {
          runEnd = sample.x + sampleX / 2;
        }
      }
      if (runStart !== null && runEnd - runStart > 0.2) {
        guards.push({
          floorId: floor.id,
          rect: {
            minX: Math.max(hole.minX, runStart),
            maxX: Math.min(hole.maxX, runEnd),
            minZ: edgeZ - 0.05,
            maxZ: edgeZ + 0.05
          },
          elevation: floor.elevation,
          height: 0.98
        });
      }
    }
  }
  return guards;
}

export function buildPlan(building = null) {
  const data = building || BUILDING_DATA;
  if (!data) throw new Error('Bina verisi bulunamadı');
  const floors = data.floors.map((floor) => buildFloorPlan(floor, data.floors));
  const floorsById = Object.fromEntries(floors.map((floor) => [floor.id, floor]));
  const stairs = data.stairs.map((stair) => buildStair(stair, floorsById));
  const doors = floors.flatMap((floor) => floor.doors);
  const windows = floors.flatMap((floor) => floor.windows);
  const guards = computeHoleGuards(floors, stairs);
  const floorContractProblems = validateFloors(floors);
  const plan = {
    meta: data.meta,
    site: data.site,
    wells: data.wells,
    floors,
    floorsById,
    subAreas: SUB_AREAS,
    floorContractProblems,
    stairs,
    doors,
    windows,
    guards,
    walls: floors.flatMap((floor) => floor.walls),
    slabs: floors.flatMap((floor) => floor.slabs),
    assumptions: [
      'Kat yüksekliği 3.2 m ve döşeme kalınlığı 0.22 m blokout varsayımıdır.',
      'Koridor genişliği 2.3 m kullanıcı tarifindeki "ince-uzun" karaktere göre seçilmiş geçici değerdir.',
      'Merdiven konumu ve kolu kullanıcı planıyla doğrulanmamıştır.',
      'Müdür odası, personel odası ve bodrum alanlarının işlev/konumları doğrulanmamıştır.',
      'Kapı, pencere ve mobilya ölçüleri prototip varsayımıdır.'
    ]
  };
  return plan;
}

export { intersectRects };
