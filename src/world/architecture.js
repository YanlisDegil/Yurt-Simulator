/**
 * MİMARİ GEOMETRİ ÜRETİCİ — plandan görsel parçalar, collider'lar ve yürüme yüzeyleri.
 *
 * Çıktı saf veridir (Three.js yok). Hem sahne kurucu hem fizik hem testler aynı
 * parçaları kullanır: görünen dünya ile fiziksel dünya aynı kaynaktan gelir.
 *
 * Parça biçimi:
 *   { kind:'box', mat, c:[x,y,z], s:[w,h,d], rot?:[rx,ry,rz], shadow?:'both'|'cast'|'receive'|'none' }
 *   { kind:'cyl', mat, c:[x,y,z], r, h, rot?:[rx,ry,rz], shadow? }
 */

import { BUILDING, CAMERA } from '../config.js';
import { subtractRects } from '../core/math.js';

const EPS = 1e-6;

function box(mat, c, s, options = {}) {
  return {
    kind: 'box',
    mat,
    c: [c[0], c[1], c[2]],
    s: [s[0], s[1], s[2]],
    rot: options.rot || null,
    shadow: options.shadow || 'both',
    solid: options.solid !== false
  };
}

function cylinder(mat, c, r, h, options = {}) {
  return {
    kind: 'cyl',
    mat,
    c: [c[0], c[1], c[2]],
    r,
    h,
    rot: options.rot || null,
    shadow: options.shadow || 'both',
    solid: false
  };
}

function addCollider(colliders, part, tag) {
  const [cx, cy, cz] = part.c;
  const [sx, sy, sz] = part.s;
  colliders.push({
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minY: cy - sy / 2,
    maxY: cy + sy / 2,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
    tag
  });
}

function wallPiece(dir, line, a, b, y0, y1, thickness, mat, colliders, tag) {
  if (b - a <= EPS || y1 - y0 <= EPS) return null;
  const cy = (y0 + y1) / 2;
  const part = dir === 'x'
    ? box(mat, [(a + b) / 2, cy, line], [b - a, y1 - y0, thickness])
    : box(mat, [line, cy, (a + b) / 2], [thickness, y1 - y0, b - a]);
  colliders && addCollider(colliders, part, tag);
  return part;
}

function addWindowFrame(parts, colliders, win, wallThickness, elevation) {
  const { wallDir, line, start, end, sill, height } = win;
  const header = sill + height;
  const width = end - start;
  const center = (start + end) / 2;
  const yMid = elevation + sill + height / 2;
  const frameDepth = wallThickness * 0.55;
  const fw = 0.065;

  const mk = (alongCenter, alongSize, yCenter, ySize, depth, mat = 'trim') => {
    if (wallDir === 'x') {
      parts.push(box(mat, [alongCenter, yCenter, line], [alongSize, ySize, depth]));
    } else {
      parts.push(box(mat, [line, yCenter, alongCenter], [depth, ySize, alongSize]));
    }
  };

  const yBottom = elevation + sill + fw / 2;
  const yTop = elevation + header - fw / 2;
  const startInner = start + fw / 2;
  const endInner = end - fw / 2;

  // Alt ve üst kayıtlar
  mk(center, width, yBottom, fw, frameDepth);
  mk(center, width, yTop, fw, frameDepth);
  // Yan kayıtlar
  mk(startInner, fw, elevation + sill + height / 2, height, frameDepth);
  mk(endInner, fw, elevation + sill + height / 2, height, frameDepth);

  // Orta dikme ve lento
  if (width > 1.15) {
    mk(center, 0.05, elevation + sill + height / 2, height - fw, frameDepth * 0.9);
  }
  if (height > 1.3) {
    mk(center, width - fw, elevation + sill + height * 0.62, 0.05, frameDepth * 0.9);
  }

  // Cam
  const glassThickness = 0.018;
  if (wallDir === 'x') {
    parts.push(box('glass', [center, yMid, line], [width - fw, height - fw, glassThickness], { shadow: 'none', solid: false }));
  } else {
    parts.push(box('glass', [line, yMid, center], [glassThickness, height - fw, width - fw], { shadow: 'none', solid: false }));
  }

  // İç denizlik (duvarın iç yüzüne doğru)
  const normal = win.normal;
  const inward = wallThickness / 2 + 0.075;
  parts.push(
    wallDir === 'x'
      ? box('sill', [center, elevation + sill - 0.025, line + normal.z * inward], [width + 0.1, 0.05, 0.2])
      : box('sill', [line + normal.x * inward, elevation + sill - 0.025, center], [0.2, 0.05, width + 0.1])
  );

  // Cam engeli: oyuncu pencereden geçemez
  const glassCollider = wallDir === 'x'
    ? { minX: start, maxX: end, minY: elevation + sill, maxY: elevation + header, minZ: line - 0.06, maxZ: line + 0.06 }
    : { minX: line - 0.06, maxX: line + 0.06, minY: elevation + sill, maxY: elevation + header, minZ: start, maxZ: end };
  colliders.push({ ...glassCollider, tag: `window:${win.id}` });
}

function addDoorFrame(parts, door, elevation) {
  const { wallDir, line, openingStart, openingEnd, height, wallThickness } = door;
  const jamb = 0.06;
  const depth = wallThickness + 0.03;
  const y0 = elevation;
  const y1 = elevation + height;
  const parts2 = [];

  const along = (a, b, yc, ys, d = depth, mat = 'trim') => {
    if (wallDir === 'x') {
      parts2.push(box(mat, [(a + b) / 2, yc, line], [b - a, ys, d]));
    } else {
      parts2.push(box(mat, [line, yc, (a + b) / 2], [d, ys, b - a]));
    }
  };

  along(openingStart, openingStart + jamb, (y0 + y1) / 2, height);
  along(openingEnd - jamb, openingEnd, (y0 + y1) / 2, height);
  along(openingStart + jamb, openingEnd - jamb, y1 - 0.03, 0.06);

  // Kapı kasası çevresi (her iki yüz)
  const proud = 0.018;
  for (const side of [-1, 1]) {
    const off = side * (wallThickness / 2 + proud / 2);
    const casing = (a, b, yc, ys) => {
      if (wallDir === 'x') {
        parts2.push(box('trim', [(a + b) / 2, yc, line + off], [b - a, ys, proud]));
      } else {
        parts2.push(box('trim', [line + off, yc, (a + b) / 2], [proud, ys, b - a]));
      }
    };
    casing(openingStart - 0.07, openingStart, (y0 + y1) / 2, height + 0.07);
    casing(openingEnd, openingEnd + 0.07, (y0 + y1) / 2, height + 0.07);
    casing(openingStart - 0.07, openingEnd + 0.07, y1 + 0.035, 0.07);
  }

  parts.push(...parts2);
}

function buildWalls(plan) {
  const parts = [];
  const colliders = [];
  const signs = [];

  plan.walls.forEach((wall, wallIndex) => {
    const y0 = wall.elevation;
    const y1 = wall.elevation + wall.height;
    // İç duvarlarda deterministik renk çeşitliliği: monokrom beyaz kutu hissini kırar.
    const accent = wallIndex % 9 === 4 ? 'wallAccent' : wallIndex % 11 === 7 ? 'wallAccentWarm' : 'wall';
    const mat = wall.exterior ? 'facade' : accent;
    let cursor = wall.start;

    for (const opening of wall.openings) {
      if (opening.start > cursor + EPS) {
        parts.push(wallPiece(wall.dir, wall.line, cursor, opening.start, y0, y1, wall.thickness, mat, colliders, `wall:${wall.id}`));
      }
      if (opening.sill > 0.001) {
        parts.push(wallPiece(wall.dir, wall.line, opening.start, opening.end, y0, y0 + opening.sill, wall.thickness, mat, colliders, `wall:${wall.id}`));
      }
      if (opening.header < wall.height - 0.001) {
        parts.push(wallPiece(wall.dir, wall.line, opening.start, opening.end, y0 + opening.header, y1, wall.thickness, mat, colliders, `wall:${wall.id}`));
      }
      cursor = opening.end;
    }
    if (cursor < wall.end - EPS) {
      parts.push(wallPiece(wall.dir, wall.line, cursor, wall.end, y0, y1, wall.thickness, mat, colliders, `wall:${wall.id}`));
    }

    for (const opening of wall.openings) {
      if (opening.kind === 'door' || opening.kind === 'passage') {
        const door = plan.doors.find((entry) => entry.id === opening.meta?.doorId);
        if (door) {
          addDoorFrame(parts, door, wall.elevation);

          if (door.label) {
            const center = (opening.start + opening.end) / 2;
            const y = wall.elevation + door.height + 0.16;
            for (const side of [-1, 1]) {
              const offset = side * (wall.thickness / 2 + 0.012);
              signs.push(
                wall.dir === 'x'
                  ? { text: door.label, position: [center, y, wall.line + offset], normal: [0, side] }
                  : { text: door.label, position: [wall.line + offset, y, center], normal: [side, 0] }
              );
            }
          }
        } else if (opening.kind === 'passage') {
          // Geçişlerde üstte kasa; kapı kanadı yok.
        }
      }
      if (opening.kind === 'window') {
        const win = plan.windows.find((entry) => entry.id === opening.meta?.windowId);
        if (win) {
          addWindowFrame(parts, colliders, win, wall.thickness, wall.elevation);
        }
      }
    }
  });

  return { parts, colliders, signs };
}

function buildSlabs(plan) {
  const parts = [];
  const walkables = [];
  const slabThickness = BUILDING.slabThickness;

  for (const floor of plan.floors) {
    for (const slab of floor.slabs) {
      const { rect, floorMaterial, elevation } = { ...slab, elevation: floor.elevation };
      const width = rect.maxX - rect.minX;
      const depth = rect.maxZ - rect.minZ;
      if (width <= EPS || depth <= EPS) continue;
      const cx = (rect.minX + rect.maxX) / 2;
      const cz = (rect.minZ + rect.maxZ) / 2;

      // Yapısal döşeme (alt yüzü alt katın tavanıdır)
      parts.push(
        box(
          'ceiling',
          [cx, elevation - slabThickness / 2 - 0.01, cz],
          [width, slabThickness - 0.01, depth],
          { shadow: 'both' }
        )
      );
      // Zemin kaplaması
      parts.push(
        box(floorMaterial, [cx, elevation - 0.01, cz], [width, 0.02, depth], { shadow: 'receive' })
      );
      walkables.push({
        minX: rect.minX,
        maxX: rect.maxX,
        minZ: rect.minZ,
        maxZ: rect.maxZ,
        y: elevation,
        tag: `slab:${floor.id}:${slab.cellId}`
      });
    }
  }
  return { parts, walkables };
}

function buildStairs(plan) {
  const parts = [];
  const colliders = [];
  const walkables = [];
  const lights = [];

  for (const stair of plan.stairs) {
    const lower = stair.lowerElevation;
    const upper = stair.upperElevation;

    for (const step of stair.steps) {
      const { rect, topY } = step;
      const width = rect.maxX - rect.minX;
      const depth = rect.maxZ - rect.minZ;
      const cx = (rect.minX + rect.maxX) / 2;
      const cz = (rect.minZ + rect.maxZ) / 2;
      const height = topY - lower;
      if (height <= EPS) continue;
      const part = box('stone', [cx, lower + height / 2, cz], [width, height, depth]);
      parts.push(part);

      // Kaymaz burun şeridi
      const ascendingTowardNegativeZ = step.flight === 'east';
      const noseDepth = 0.05;
      const noseZ = ascendingTowardNegativeZ ? rect.minZ + noseDepth / 2 : rect.maxZ - noseDepth / 2;
      parts.push(box('metal', [cx, topY - 0.006, noseZ], [width, 0.012, noseDepth], { shadow: 'receive', solid: false }));

      walkables.push({ ...rect, y: topY, tag: `stair:${stair.id}:${step.flight}:${step.index}` });
    }

    // Ara sahanlık
    const landing = stair.landing;
    const lw = landing.rect.maxX - landing.rect.minX;
    const ld = landing.rect.maxZ - landing.rect.minZ;
    const lcx = (landing.rect.minX + landing.rect.maxX) / 2;
    const lcz = (landing.rect.minZ + landing.rect.maxZ) / 2;
    parts.push(
      box('ceiling', [lcx, landing.topY - 0.19, lcz], [lw, 0.22, ld], { shadow: 'both' })
    );
    parts.push(box('stone', [lcx, landing.topY - 0.02, lcz], [lw, 0.04, ld], { shadow: 'receive' }));
    walkables.push({ ...landing.rect, y: landing.topY, tag: `stair:${stair.id}:landing` });

    // Orta duvar / parapet
    const parapet = stair.parapet;
    const pw = parapet.rect.maxX - parapet.rect.minX;
    const pd = parapet.rect.maxZ - parapet.rect.minZ;
    const pcx = (parapet.rect.minX + parapet.rect.maxX) / 2;
    const pcz = (parapet.rect.minZ + parapet.rect.maxZ) / 2;
    const parapetHeight = parapet.topY - lower;
    const parapetPart = box('wall', [pcx, lower + parapetHeight / 2, pcz], [pw, parapetHeight, pd]);
    parts.push(parapetPart);
    addCollider(colliders, parapetPart, `stair:${stair.id}:parapet`);
    parts.push(box('wood', [pcx, parapet.topY + 0.03, pcz], [pw + 0.06, 0.06, pd], { solid: false }));

    // Küpeşteler ve dikmeler (görsel)
    const railHeight = BUILDING.stair.handrailHeight;
    const halfRise = stair.totalRise / 2;
    const railAngle = Math.atan2(halfRise, stair.runLength);
    const railLength = Math.hypot(halfRise, stair.runLength) + 0.12;
    const flightBottomZ = stair.strip.rect.minZ;
    const flightTopZ = stair.landing.rect.maxZ;

    const flights = [
      {
        rect: stair.eastFlight,
        fromY: lower,
        fromZ: flightBottomZ,
        toY: lower + halfRise,
        toZ: flightTopZ,
        angle: railAngle
      },
      {
        rect: stair.westFlight,
        fromY: lower + halfRise,
        fromZ: flightTopZ,
        toY: upper,
        toZ: flightBottomZ,
        angle: -railAngle
      }
    ];

    for (const flight of flights) {
      const midZ = (flight.fromZ + flight.toZ) / 2;
      const midY = (flight.fromY + flight.toY) / 2 + railHeight;
      for (const x of [flight.rect.minX + 0.05, flight.rect.maxX - 0.05]) {
        parts.push(
          box('wood', [x, midY, midZ], [0.05, 0.05, railLength], {
            rot: [flight.angle, 0, 0],
            solid: false
          })
        );
        for (const t of [0.12, 0.5, 0.88]) {
          const z = flight.fromZ + (flight.toZ - flight.fromZ) * t;
          const stepY = flight.fromY + (flight.toY - flight.fromY) * t;
          parts.push(cylinder('metal', [x, stepY + railHeight / 2, z], 0.018, railHeight, { solid: false }));
        }
      }
    }

    // Merdiven boşluğu aydınlatma ankrajı
    lights.push({
      id: `light-${stair.id}`,
      floorId: stair.lowerFloor,
      roomId: null,
      position: [(stair.inner.minX + stair.inner.maxX) / 2, stair.landing.topY + 1.5, stair.landing.rect.maxZ + 0.5],
      color: 0xf4f7ff,
      intensity: 9,
      distance: 9,
      kind: 'stair'
    });
  }

  return { parts, colliders, walkables, lights };
}

function buildGuards(plan) {
  const parts = [];
  const colliders = [];
  for (const guard of plan.guards || []) {
    const { rect } = guard;
    const width = rect.maxX - rect.minX;
    const depth = rect.maxZ - rect.minZ;
    if (width <= 0.1 || depth <= 0) continue;
    const cx = (rect.minX + rect.maxX) / 2;
    const cz = (rect.minZ + rect.maxZ) / 2;
    const base = guard.elevation;
    const postPart = box('wall', [cx, base + guard.height / 2, cz], [width, guard.height - 0.08, depth], {
      shadow: 'both'
    });
    parts.push(postPart);
    addCollider(colliders, postPart, `guard:${guard.floorId}`);
    parts.push(box('wood', [cx, base + guard.height - 0.03, cz], [width + 0.04, 0.07, depth + 0.03], { solid: false }));
    // Dikey dikmeler: görsel ritim
    const count = Math.max(2, Math.round(width / 0.9));
    for (let i = 0; i <= count; i += 1) {
      const x = rect.minX + (width * i) / count;
      parts.push(cylinder('metal', [x, base + guard.height * 0.5, cz], 0.018, guard.height - 0.06, { solid: false }));
    }
  }
  return { parts, colliders };
}

function buildRoof(plan) {
  const parts = [];
  const colliders = [];
  const site = plan.site;
  const topFloor = plan.floors[plan.floors.length - 1];
  const roofY = topFloor.elevation + topFloor.height;
  const thickness = BUILDING.roofThickness;

  const mainWell = plan.floorsById['level-2'].cells.find((cell) => cell.id === 'level-2-stair-main');
  const well = mainWell.rect;
  const skylight = {
    minX: well.minX + 0.4,
    maxX: well.maxX - 0.4,
    minZ: well.minZ + 0.3,
    maxZ: well.minZ + 1.9
  };

  const southBlock = {
    minX: site.xMin,
    minZ: site.southBlockZ,
    maxX: site.xMax,
    maxZ: site.zMax
  };
  const northBlock = {
    minX: -site.northBlockHalfWidth,
    minZ: site.zMin,
    maxX: site.northBlockHalfWidth,
    maxZ: site.southBlockZ
  };

  for (const block of [southBlock, northBlock]) {
    const pieces = subtractRects(block, [skylight]);
    for (const piece of pieces) {
      const w = piece.maxX - piece.minX;
      const d = piece.maxZ - piece.minZ;
      if (w <= EPS || d <= EPS) continue;
      const cx = (piece.minX + piece.maxX) / 2;
      const cz = (piece.minZ + piece.maxZ) / 2;
      parts.push(box('ceiling', [cx, roofY - thickness / 2, cz], [w, thickness, d]));
      parts.push(box('roof', [cx, roofY + 0.008, cz], [w, 0.02, d], { shadow: 'both', solid: false }));
    }
  }

  // Çatı korkuluğu (çevre)
  const parapet = BUILDING.parapetHeight;
  const t = 0.28;
  const segments = [
    { dir: 'x', line: site.zMax, a: southBlock.minX, b: southBlock.maxX },
    { dir: 'z', line: site.xMin, a: southBlock.minZ, b: southBlock.maxZ },
    { dir: 'z', line: site.xMax, a: southBlock.minZ, b: southBlock.maxZ },
    { dir: 'x', line: site.southBlockZ, a: southBlock.minX, b: northBlock.minX },
    { dir: 'x', line: site.southBlockZ, a: northBlock.maxX, b: southBlock.maxX },
    { dir: 'x', line: site.zMin, a: northBlock.minX, b: northBlock.maxX },
    { dir: 'z', line: northBlock.minX, a: northBlock.minZ, b: northBlock.maxZ },
    { dir: 'z', line: northBlock.maxX, a: northBlock.minZ, b: northBlock.maxZ }
  ];
  for (const seg of segments) {
    const part = wallPiece(seg.dir, seg.line, seg.a, seg.b, roofY, roofY + parapet, t, 'facade', colliders, 'roof:parapet');
    if (part) parts.push(part);
  }

  // Çatı ışıklığı
  const glassW = skylight.maxX - skylight.minX;
  const glassD = skylight.maxZ - skylight.minZ;
  const gcx = (skylight.minX + skylight.maxX) / 2;
  const gcz = (skylight.minZ + skylight.maxZ) / 2;
  parts.push(box('glass', [gcx, roofY + 0.1, gcz], [glassW, 0.02, glassD], { shadow: 'none', solid: false }));
  for (const [w, d, x, z] of [
    [glassW + 0.1, 0.08, gcx, skylight.minZ],
    [glassW + 0.1, 0.08, gcx, skylight.maxZ],
    [0.08, glassD, skylight.minX, gcz],
    [0.08, glassD, skylight.maxX, gcz]
  ]) {
    parts.push(box('metal', [x, roofY + 0.1, z], [w, 0.08, d], { solid: false }));
  }

  return { parts, colliders, roofY, skylight };
}

function buildExterior(plan) {
  const parts = [];
  const site = plan.site;
  const spanX = 110;
  const spanZ = 110;
  const cx = (site.xMin + site.xMax) / 2;
  const cz = (site.zMin + site.zMax) / 2;
  parts.push(box('grass', [cx, -0.6, cz], [spanZ, 1.2, spanX], { shadow: 'receive' }));

  // Giriş önü asfalt/toprak yol
  parts.push(box('asphalt', [0, -0.02, site.zMax + 5.5], [12, 0.06, 11], { shadow: 'receive' }));
  parts.push(box('asphalt', [0, -0.035, site.zMax + 0.6], [7.2, 0.09, 1.6], { shadow: 'receive' }));

  // Ağaçlar (deterministik, sadece dış görünüm)
  const trees = [
    [-12, 2], [-13, 9], [-11.5, 17], [12.5, 3], [13.5, 11], [12, 18],
    [-16, -4], [16.5, -5], [-14, -13], [14, -14], [-10, 22], [10.5, 23],
    [-20, 8], [20, 10], [18, -18], [-18, -17]
  ];
  for (const [x, z] of trees) {
    const h = 4.2 + ((x * 7 + z * 3) % 5) * 0.35;
    parts.push(cylinder('woodDark', [x, h / 2 - 0.4, z], 0.16, h, { solid: false }));
    parts.push(cylinder('plant', [x, h + 0.6, z], 1.5, 2.8, { solid: false, shadow: 'cast' }));
    parts.push(cylinder('plant', [x, h + 1.9, z], 1.0, 2.0, { solid: false, shadow: 'cast' }));
  }

  return { parts };
}

/** Odalara ve koridorlara tavan armatürü + ışık ankrajı yerleştirir. */
function buildLighting(plan) {
  const parts = [];
  const lights = [];

  const addFixture = (floor, room, x, z, color, intensity, distance, kind = 'room') => {
    const y = floor.elevation + floor.height - 0.19;
    parts.push(box('lightPanel', [x, y, z], [0.62, 0.06, 0.62], { shadow: 'none', solid: false }));
    parts.push(box('metal', [x, y + 0.05, z], [0.7, 0.05, 0.7], { shadow: 'none', solid: false }));
    lights.push({
      id: `light-${floor.id}-${lights.length}`,
      floorId: floor.id,
      roomId: room ? room.id : null,
      position: [x, y - 0.35, z],
      color,
      intensity,
      distance,
      kind
    });
  };

  for (const floor of plan.floors) {
    const isBasement = floor.id === 'basement';
    const warm = isBasement ? 0xffe3b8 : 0xfff0d8;
    const cool = 0xeef4ff;

    for (const room of floor.rooms) {
      const bounds = room.bounds;
      const width = bounds.maxX - bounds.minX;
      const depth = bounds.maxZ - bounds.minZ;
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cz = (bounds.minZ + bounds.maxZ) / 2;

      if (room.kind === 'stair') {
        addFixture(floor, room, cx, cz + depth * 0.25, cool, 8, 8, 'stair');
        continue;
      }
      if (room.kind === 'corridor') {
        const count = Math.max(3, Math.round(depth / 4.2));
        for (let i = 0; i < count; i += 1) {
          const z = bounds.minZ + depth * ((i + 0.5) / count);
          addFixture(floor, room, cx, z, warm, 7, 7.5, 'corridor');
        }
        continue;
      }
      if (room.kind === 'hall' || width * depth > 55) {
        const cols = width > 8 ? 2 : 1;
        const rows = Math.max(2, Math.round(depth / 7));
        for (let i = 0; i < cols; i += 1) {
          for (let j = 0; j < rows; j += 1) {
            const x = cols === 1 ? cx : bounds.minX + width * (0.3 + i * 0.4);
            const z = bounds.minZ + depth * ((j + 0.5) / rows);
            addFixture(floor, room, x, z, room.kind === 'wet' ? cool : warm, 8, 9, room.kind);
          }
        }
        continue;
      }
      addFixture(floor, room, cx, cz, room.kind === 'wet' ? cool : warm, 7, 6.5, room.kind);
    }
  }

  return { parts, lights };
}

export function buildArchitecture(plan) {
  const walls = buildWalls(plan);
  const slabs = buildSlabs(plan);
  const stairs = buildStairs(plan);
  const roof = buildRoof(plan);
  const exterior = buildExterior(plan);
  const guards = buildGuards(plan);
  const lighting = buildLighting(plan);

  return {
    parts: [...walls.parts, ...slabs.parts, ...stairs.parts, ...roof.parts, ...exterior.parts, ...guards.parts, ...lighting.parts],
    colliders: [...walls.colliders, ...stairs.colliders, ...roof.colliders, ...guards.colliders],
    walkables: [...slabs.walkables, ...stairs.walkables],
    lights: [...lighting.lights, ...stairs.lights],
    signs: walls.signs,
    roof: { y: roof.roofY, skylight: roof.skylight },
    stats: {
      partCount: walls.parts.length + slabs.parts.length + stairs.parts.length + roof.parts.length + exterior.parts.length + guards.parts.length + lighting.parts.length,
      colliderCount: walls.colliders.length + stairs.colliders.length + roof.colliders.length + guards.colliders.length,
      walkableCount: slabs.walkables.length + stairs.walkables.length,
      lightCount: lighting.lights.length + stairs.lights.length
    }
  };
}

export function cameraSettings() {
  return { fov: CAMERA.fov, near: CAMERA.near, far: CAMERA.far };
}

export { subtractRects };
