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

/**
 * YÜZEY AYIRMA (z-fighting) OFSETLERİ.
 *
 * Aynı düzlemde üst üste binen iki yatay yüz, GPU derinlik tamponunda aynı değeri
 * alır ve kamera hareket ettikçe "piksel piksel" parıldar. Bu yüzden her yatay
 * yüzeyin kotu birbirinden en az `SURFACE_EPS` ayrılır:
 *   • duvar üstü, üst katın zemin kaplamasının 1 mm altında biter,
 *   • dış zemin (çim/asfalt) bina zemininin altında kalır,
 *   • burun profilleri basamak kaplamasının içine gömülür.
 */
const SURFACE_EPS = 0.021;
// Dış zemin, giriş basamaklarının indiği avlu kotundadır (giriş kapısı biraz
// yüksekte — kullanıcı tarifi). Basamak sayısı/yüksekliği ENTRY verisinden gelir.
const TERRAIN_TOP = -0.46;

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
  // Çerçeve + cam, CC0 pencere modeliyle değiştirilebilir (r16). Parçalar
  // `assetSwap` ile işaretlenir; denizlik (sill) her durumda prosedürel kalır.
  const tagFrame = (part) => {
    part.entityId = `window:${win.id}`;
    part.assetSwap = 'window';
    return part;
  };
  const header = sill + height;
  const width = end - start;
  const center = (start + end) / 2;
  const yMid = elevation + sill + height / 2;
  const frameDepth = wallThickness * 0.55;
  const fw = 0.065;

  const mk = (alongCenter, alongSize, yCenter, ySize, depth, mat = 'trim') => {
    if (wallDir === 'x') {
      parts.push(tagFrame(box(mat, [alongCenter, yCenter, line], [alongSize, ySize, depth])));
    } else {
      parts.push(tagFrame(box(mat, [line, yCenter, alongCenter], [depth, ySize, alongSize])));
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
    parts.push(tagFrame(box('windowGlass', [center, yMid, line], [width - fw, height - fw, glassThickness], { shadow: 'none', solid: false })));
  } else {
    parts.push(tagFrame(box('windowGlass', [line, yMid, center], [glassThickness, height - fw, width - fw], { shadow: 'none', solid: false })));
  }

  // İç denizlik (duvarın iç yüzüne doğru)
  const normal = win.normal;
  const inward = wallThickness / 2 + 0.075;
  parts.push(
    wallDir === 'x'
      ? box('sill', [center, elevation + sill - 0.02, line + normal.z * inward], [width + 0.1, 0.05, 0.2])
      : box('sill', [line + normal.x * inward, elevation + sill - 0.02, center], [0.2, 0.05, width + 0.1])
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
    // Üst kat zemin kaplaması `elevation + height - 0.02`de başlar; duvarı 1 mm
    // altta bitirerek aynı düzlemde iki yüz oluşmasını engelliyoruz.
    // Köşelerde dik duvarlar hacim olarak kesişir; üst kotlarını 2.5 mm farklı
    // tutarak kesişen bölgede de çakışan yatay yüz bırakmıyoruz.
    const topTrim = SURFACE_EPS + (wall.dir === 'z' ? 0.0025 : 0);
    const y1 = wall.elevation + wall.height - topTrim;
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

    const TREAD = 0.045; // ahşap basamak kaplaması
    const RISER = 0.014; // rıht kaplaması kalınlığı
    const lastTopByFlight = { east: lower, west: lower + stair.totalRise / 2 };

    for (const step of stair.steps) {
      const { rect, topY } = step;
      const width = rect.maxX - rect.minX;
      const depth = rect.maxZ - rect.minZ;
      const cx = (rect.minX + rect.maxX) / 2;
      const cz = (rect.minZ + rect.maxZ) / 2;
      const height = topY - lower;
      if (height <= EPS) continue;
      const rise = Math.max(0.06, topY - (lastTopByFlight[step.flight] ?? lower));
      lastTopByFlight[step.flight] = topY;

      // Basamağın alçalan tarafı: rıht kaplamasının oturacağı yüz.
      const ascendingTowardNegativeZ = step.flight === 'east';
      const descendSign = ascendingTowardNegativeZ ? 1 : -1; // alçalan taraf +Z (east) / −Z (west)
      const faceZ = ascendingTowardNegativeZ ? rect.maxZ : rect.minZ;

      // Taşıyıcı gövde (beton): kaplama kalınlığı kadar alçak biter ve rıht
      // kaplamasına yer açmak için alçalan yüzden 1.4 cm içeride durur.
      // Gövde aynı zamanda KATI kutudur: merdivenin içinden (alttan, yandan)
      // geçilemez — yalnız yürüme yüzeyi tanımlamak yetmiyordu.
      // Taşıyıcı gövde (beton): basamak kaplamasının ALTINDA ince bir eğimli
      // plak. Eskiden gövde kat kotundan basamak kotuna kadar doluydu; bu dolgu
      // üstteki kolun altında 1.6 m'lik bir tavan oluşturup merdiveni çıkarken
      // kafanın/kameranın zeminden geçmesine yol açıyordu (ALAN 11/32).
      const bodyThickness = 0.26;
      const bodyCenterY = topY - TREAD - bodyThickness / 2;
      const stepBody = box(
        'stone',
        [cx, bodyCenterY, cz - (descendSign * RISER) / 2],
        [width, bodyThickness, Math.max(0.02, depth - RISER)]
      );
      parts.push(stepBody);
      // Katı kutu üst yüzü basamak kaplamasının hemen altında: tırmanırken
      // kendi basamağı engele dönüşmüyor, alttan geçmek de mümkün değil.
      // NOT: Basamaklar katı kutu YAPILMAZ. Oyuncu kapsülü (r = 0.30 m) basamak
      // derinliğinden (0.28 m) büyük; iki basamak ilerideki rıht kapsüle değip
      // tırmanışı kilitliyordu. Basamaklar yürüme yüzeyi (walkable) olarak
      // çözülür; geçiş engeli yalnız sahanlık gövdeleridir.
      // Ahşap basamak kaplaması: 1 cm öne taşan burun payı ile.
      parts.push(
        box('stairTread', [cx, topY - TREAD / 2, cz], [width - 0.012, TREAD, depth + 0.01], {
          shadow: 'receive'
        })
      );

      // Rıht yüzü: basamağın alçalan tarafındaki dikey kaplama (gövdenin önünde).
      const riserZ = faceZ - (descendSign * RISER) / 2;
      parts.push(
        box('stairRiser', [cx, topY - TREAD - rise / 2, riserZ], [width - 0.02, rise + 0.004, RISER], {
          solid: false,
          shadow: 'both'
        })
      );

      // Kaymaz metal burun: kaplamanın **basılan** ön kenarında (alçalan taraf),
      // 3 mm gömülü, 7 mm dışarıda.
      const noseDepth = 0.05;
      const noseZ = faceZ - (descendSign * noseDepth) / 2;
      parts.push(
        box('metal', [cx, topY + 0.002, noseZ], [width - 0.01, 0.01, noseDepth], {
          shadow: 'receive',
          solid: false
        })
      );

      walkables.push({ ...rect, y: topY, tag: `stair:${stair.id}:${step.flight}:${step.index}` });
    }

    // Ara sahanlık
    const landing = stair.landing;
    const lw = landing.rect.maxX - landing.rect.minX;
    const ld = landing.rect.maxZ - landing.rect.minZ;
    const lcx = (landing.rect.minX + landing.rect.maxX) / 2;
    const lcz = (landing.rect.minZ + landing.rect.maxZ) / 2;
    parts.push(
      box('ceiling', [lcx, landing.topY - 0.21, lcz], [lw, 0.22, ld], { shadow: 'both' })
    );
    parts.push(box('stone', [lcx, landing.topY - 0.06, lcz], [lw, 0.08, ld], { shadow: 'receive' }));
    // Sahanlık da katı: altından/üstünden slab içinden geçilmiyor.
    addCollider(
      colliders,
      box('stone', [lcx, landing.topY - 0.16, lcz], [lw, 0.32, ld], { solid: false }),
      `stair:${stair.id}:landing`
    );
    parts.push(
      box('stairTread', [lcx, landing.topY - 0.01, lcz], [lw - 0.02, 0.02, ld - 0.02], { shadow: 'receive' })
    );
    walkables.push({ ...landing.rect, y: landing.topY, tag: `stair:${stair.id}:landing` });

    // Orta duvar / parapet
    const parapet = stair.parapet;
    const pw = parapet.rect.maxX - parapet.rect.minX;
    const pd = parapet.rect.maxZ - parapet.rect.minZ;
    const pcx = (parapet.rect.minX + parapet.rect.maxX) / 2;
    const pcz = (parapet.rect.minZ + parapet.rect.maxZ) / 2;
    // Üstü üst kat zemin kaplamasının (elevation − 0.02) 1 mm altında: aynı
    // düzlemde iki yüz kalmaz. Küpeşte kapağı bu yüksekliğe oturur.
    const parapetTop = parapet.topY - SURFACE_EPS;
    const parapetHeight = parapetTop - lower;
    const parapetPart = box('wall', [pcx, lower + parapetHeight / 2, pcz], [pw, parapetHeight, pd]);
    parts.push(parapetPart);
    addCollider(colliders, parapetPart, `stair:${stair.id}:parapet`);
    parts.push(
      box('woodDark', [pcx, parapetTop + 0.03, pcz], [pw + 0.06, 0.06, pd + 0.02], { solid: false })
    );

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
      // Yan kiriş (stringer): basamakların yanındaki ahşap taşıyıcı, merdiveni
      // "kutu yığını" olmaktan çıkarır. İki yanda ince levha.
      for (const x of [flight.rect.minX + 0.012, flight.rect.maxX - 0.012]) {
        parts.push(
          box('woodDark', [x, (flight.fromY + flight.toY) / 2 + 0.32, midZ], [0.024, 0.34, railLength], {
            rot: [flight.angle, 0, 0],
            solid: false
          })
        );
      }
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

    // Merdiven boşluğu aydınlatma ankrajı — bodrumda kat profiliyle ölçeklenir.
    const stairProfile = FLOOR_LIGHT_PROFILE[stair.lowerFloor] || FLOOR_LIGHT_PROFILE.default;
    lights.push({
      id: `light-${stair.id}`,
      floorId: stair.lowerFloor,
      roomId: null,
      position: [(stair.inner.minX + stair.inner.maxX) / 2, stair.landing.topY + 1.5, stair.landing.rect.maxZ + 0.5],
      color: 0xf4f7ff,
      intensity: 9 * stairProfile.intensityScale,
      distance: 9 * stairProfile.distanceScale,
      kind: 'stair'
    });
  }

  return { parts, colliders, walkables, lights };
}

/**
 * SÜPÜRGELİK (skirting) — oda kenarlarında 9 cm yüksekliğinde ahşap bordür.
 *
 * İç mekânı "kutu" hissinden çıkarır: duvar ile zemin arasındaki keskin birleşimi
 * kapatır. Kapı ve geçiş açıklıkları duvar açıklık listesinden okunur, bordür
 * oralarda kesilir. Duvarın iç yüzünden 8 mm dışarıda durur ve zemin kaplamasının
 * 1 mm üstünde başlar; böylece hiçbir yatay yüz başka bir yüzle aynı düzleme
 * gelmez (z-fighting yok).
 */
function buildSkirting(plan) {
  const parts = [];
  const HEIGHT = 0.09;
  const THICK = 0.018;
  const GAP = 0.008;
  const DOOR_MARGIN = 0.08;

  const wallsByLine = new Map();
  for (const wall of plan.walls) {
    const key = `${wall.dir}|${wall.line.toFixed(3)}`;
    if (!wallsByLine.has(key)) wallsByLine.set(key, { thickness: wall.thickness, openings: [] });
    const entry = wallsByLine.get(key);
    entry.thickness = Math.max(entry.thickness, wall.thickness);
    for (const opening of wall.openings) {
      entry.openings.push([opening.start - DOOR_MARGIN, opening.end + DOOR_MARGIN]);
    }
  }

  function segmentsWithoutOpenings(dir, line, from, to) {
    const entry = wallsByLine.get(`${dir}|${line.toFixed(3)}`);
    // Kenarı kesen açıklıklar (kapı/geçiş) + kenarı dik kesen duvarlar.
    const cuts = (entry?.openings || []).slice();
    const perpDir = dir === 'z' ? 'x' : 'z';
    for (const wall of wallsByDir.get(perpDir) || []) {
      const a = Math.min(wall.start, wall.end);
      const b = Math.max(wall.start, wall.end);
      // Duvarın boyu kenar çizgisini kapsıyor mu? (dik duvar, kenarı keser)
      if (line < a - 0.06 || line > b + 0.06) continue;
      const half = wall.thickness / 2 + 0.004;
      const center = wall.line;
      if (center + half <= from || center - half >= to) continue;
      cuts.push([center - half, center + half]);
    }
    let segments = [[from, to]];
    for (const [start, end] of cuts.slice().sort((a, b) => a[0] - b[0])) {
      const next = [];
      for (const [a, b] of segments) {
        if (end <= a || start >= b) {
          next.push([a, b]);
          continue;
        }
        if (start > a) next.push([a, start]);
        if (end < b) next.push([end, b]);
      }
      segments = next;
    }
    return segments.filter(([a, b]) => b - a > 0.12);
  }

  const insetFor = (dir, line) => {
    const entry = wallsByLine.get(`${dir}|${line.toFixed(3)}`);
    return (entry ? entry.thickness / 2 : 0.06) + GAP + THICK / 2;
  };

  // Kenarın uçlarındaki dik duvarların yarı kalınlığı kadar kısalt: bordür
  // köşede komşu duvarın gövdesine girmesin (duvar içinde kaybolan tahta).
  const wallsByDir = new Map();
  for (const wall of plan.walls) {
    if (!wallsByDir.has(wall.dir)) wallsByDir.set(wall.dir, []);
    wallsByDir.get(wall.dir).push(wall);
  }
  const perpendicularHalfThickness = (dir, line, acrossCoord) => {
    let half = 0;
    for (const wall of wallsByDir.get(dir) || []) {
      if (Math.abs(wall.line - line) > 0.05) continue;
      const a = Math.min(wall.start, wall.end);
      const b = Math.max(wall.start, wall.end);
      if (acrossCoord < a - 0.02 || acrossCoord > b + 0.02) continue;
      half = Math.max(half, wall.thickness / 2);
    }
    return half;
  };

  for (const floor of plan.floors) {
    const centerY = floor.elevation + 0.001 + HEIGHT / 2;
    for (const room of floor.rooms) {
      if (room.kind === 'stair') continue;
      for (const rect of room.rects || []) {
        const edges = [
          { dir: 'z', line: rect.minX, from: rect.minZ, to: rect.maxZ, sign: 1 },
          { dir: 'z', line: rect.maxX, from: rect.minZ, to: rect.maxZ, sign: -1 },
          { dir: 'x', line: rect.minZ, from: rect.minX, to: rect.maxX, sign: 1 },
          { dir: 'x', line: rect.maxZ, from: rect.minX, to: rect.maxX, sign: -1 }
        ];
        for (const edge of edges) {
          const inset = insetFor(edge.dir, edge.line) * edge.sign;
          const perpDir = edge.dir === 'z' ? 'x' : 'z';
          const from = edge.from + perpendicularHalfThickness(perpDir, edge.from, edge.line);
          const to = edge.to - perpendicularHalfThickness(perpDir, edge.to, edge.line);
          if (to - from <= 0.12) continue;
          for (const [a, b] of segmentsWithoutOpenings(edge.dir, edge.line, from, to)) {
            const center = (a + b) / 2;
            const length = b - a;
            parts.push(
              edge.dir === 'z'
                ? box('trim', [edge.line + inset, centerY, center], [THICK, HEIGHT, length], { shadow: 'both' })
                : box('trim', [center, centerY, edge.line + inset], [length, HEIGHT, THICK], { shadow: 'both' })
            );
          }
        }
      }
    }
  }
  return { parts };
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
      parts.push(box('ceiling', [cx, roofY - thickness / 2 - 0.004, cz], [w, thickness - 0.008, d]));
      parts.push(box('roof', [cx, roofY - 0.003, cz], [w, 0.008, d], { shadow: 'both', solid: false }));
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
    const part = wallPiece(seg.dir, seg.line, seg.a, seg.b, roofY - 0.02, roofY + parapet, t, 'facade', colliders, 'roof:parapet');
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
  // Çim üst yüzü bina zemininin 6 cm altında: iç zemin kaplamasıyla aynı düzleme
  // gelirse (eski durum) tüm zemin kat boyunca z-fighting oluşuyordu.
  parts.push(box('grass', [cx, TERRAIN_TOP - 0.3, cz], [spanX, 0.6, spanZ], { shadow: 'receive' }));

  // Giriş önü asfalt/toprak yol — iki katman farklı kotlarda (üst üste binse de
  // aynı düzleme gelmez).
  parts.push(box('asphalt', [0, -0.075, site.zMax + 5.5], [12, 0.06, 11], { shadow: 'receive' }));
  parts.push(box('asphalt', [0, -0.07, site.zMax + 0.6], [7.2, 0.09, 1.6], { shadow: 'receive' }));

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

/**
 * BODRUM YÖN LEVHALARI (ALAN 06)
 *
 * Kısıtlı aydınlatmada yön bulmayı sağlar: merdiven yönünü gösteren, ışıksız
 * (basic materyal) levhalar. Metin uydurma işlev değil, yalnız fiziksel yön tarifidir.
 */
export function buildWayfindingSigns(plan) {
  const signs = [];
  // ALAN 07: girişten bakışta sağda yemekhane, solda yönetim olduğunu söyleyen
  // iki levha. Metin yön tarifidir; işlev iddiası değildir.
  const ground = plan.floorsById?.ground ?? plan.floors.find((f) => f.id === 'ground');
  const groundCorridor = ground?.rooms.find((r) => r.kind === 'corridor');
  if (ground && groundCorridor) {
    const y = ground.elevation + 1.72;
    const nearEntrance = Math.min(groundCorridor.bounds.maxZ - 1.6, 12.2);
    signs.push({
      text: 'YEMEKHANE →',
      position: [groundCorridor.bounds.maxX - 0.02, y, nearEntrance],
      normal: [-1, 0],
      wayfinding: true
    });
    signs.push({
      text: '← YÖNETİM',
      position: [groundCorridor.bounds.minX + 0.02, y, nearEntrance - 2.0],
      normal: [1, 0],
      wayfinding: true
    });
  }
  const basement = plan.floorsById?.basement ?? plan.floors.find((f) => f.id === 'basement');
  if (!basement) return signs;
  const hall = basement.rooms.find((r) => r.kind === 'hall');
  const corridor = basement.rooms.find((r) => r.kind === 'corridor');
  if (!hall) return signs;
  const y = basement.elevation + 1.75;
  signs.push({
    text: 'MERDİVEN ↑',
    position: [hall.bounds.maxX - 0.45, y, hall.bounds.maxZ - 0.02],
    normal: [0, 1],
    wayfinding: true
  });
  if (corridor) {
    signs.push({
      text: '↑ MERDİVEN',
      position: [corridor.bounds.minX + 0.02, y, corridor.bounds.minZ + 0.9],
      normal: [1, 0],
      wayfinding: true
    });
    signs.push({
      text: '↑ MERDİVEN',
      position: [corridor.bounds.maxX - 0.02, y, corridor.bounds.maxZ - 1.2],
      normal: [-1, 0],
      wayfinding: true
    });
  }
  return signs;
}

/**
 * KAT IŞIK PROFİLİ (ALAN 06)
 *
 * Bodrum, üst katlardan daha kısıtlı aydınlatılır ama oynanabilir kalır: ışık
 * şiddeti düşer, menzili biraz artar (tek noktada karanlık kalmaz). Yön okunabilirliği
 * için bodrum koridoruna ek "MERDİVEN ↑" levhaları konur (levhalar ışıksız/basic
 * materyal olduğu için karanlıkta da okunur).
 */
export const FLOOR_LIGHT_PROFILE = Object.freeze({
  basement: Object.freeze({ intensityScale: 0.55, distanceScale: 1.15, color: 0xffdcae, wayfinding: true }),
  default: Object.freeze({ intensityScale: 1, distanceScale: 1, color: 0xfff0d8, wayfinding: false })
});

function buildLighting(plan) {
  const parts = [];
  const lights = [];

  const addFixture = (floor, room, x, z, color, intensity, distance, kind = 'room') => {
    const profile = FLOOR_LIGHT_PROFILE[floor.id] || FLOOR_LIGHT_PROFILE.default;
    const y = floor.elevation + floor.height - 0.19;
    parts.push(box('lightPanel', [x, y, z], [0.62, 0.06, 0.62], { shadow: 'none', solid: false }));
    parts.push(box('metal', [x, y + 0.05, z], [0.7, 0.05, 0.7], { shadow: 'none', solid: false }));
    lights.push({
      id: `light-${floor.id}-${lights.length}`,
      floorId: floor.id,
      roomId: room ? room.id : null,
      position: [x, y - 0.35, z],
      color,
      intensity: intensity * profile.intensityScale,
      distance: distance * profile.distanceScale,
      kind,
      provisionalProfile: profile.intensityScale !== 1
    });
  };

  for (const floor of plan.floors) {
    const profile = FLOOR_LIGHT_PROFILE[floor.id] || FLOOR_LIGHT_PROFILE.default;
    const isBasement = floor.id === 'basement';
    const warm = profile.color;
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
        // Kısa koridorlarda (giriş holü 1.4 m) üç armatür üst üste biniyordu:
        // armatür aralığı en az 0.9 m olacak şekilde sınırlanır.
        const count = Math.max(1, Math.min(Math.round(depth / 4.2), Math.floor(depth / 0.9)));
        for (let i = 0; i < count; i += 1) {
          const z = bounds.minZ + depth * ((i + 0.5) / count);
          addFixture(floor, room, cx, z, warm, 7, 7.5, 'corridor');
        }
        continue;
      }
      // r27: tam genişlikteki ıslak hacim holü (14.8 m) tek armatürle karanlık
      // kalıyordu; 8 m'den geniş mekânlar da iki kolon armatür alır.
      if (room.kind === 'hall' || width * depth > 55 || width > 8) {
        const cols = width > 8 ? 2 : 1;
        // Armatür aralığı en az 1.1 m: sığ mekânlarda (merdiven sahanlığı 1.3 m)
        // iki armatür üst üste binip z-fighting üretiyordu.
        const rows = Math.max(1, Math.min(Math.max(2, Math.round(depth / 7)), Math.floor(depth / 1.1)));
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


/**
 * GİRİŞ (ZEMİN KAT): avlu → 2 basamak → sahanlık → dış kapı.
 *
 * Kullanıcı tarifi "önce birkaç basamaklı merdivenle yukarı çıkılır, giriş kapısı
 * biraz yüksektedir" maddesini karşılar. Basamak kotları ve avlu, `site.entry`
 * verisinden (tek doğruluk kaynağı) üretilir; yürüme yüzeyleri fizik dünyasına
 * eklenir, böylece oyuncu dışarıya çıkıp geri girebilir.
 */
function buildEntry(plan) {
  const parts = [];
  const walkables = [];
  const entry = plan.site?.entry;
  if (!entry) return { parts, walkables };

  const landing = entry.landing;
  const lw = landing.maxX - landing.minX;
  const ld = landing.maxZ - landing.minZ;
  const lcx = (landing.minX + landing.maxX) / 2;
  const lcz = (landing.minZ + landing.maxZ) / 2;

  // Sahanlık: dış kapının önündeki basamak platformu (kot: giriş katı = 0).
  parts.push(box('stone', [lcx, -0.09, lcz], [lw, 0.18, ld], { shadow: 'both' }));
  parts.push(box('tile', [lcx, -0.005, lcz], [lw - 0.04, 0.02, ld - 0.04], { shadow: 'receive' }));
  walkables.push({ minX: landing.minX, maxX: landing.maxX, minZ: landing.minZ, maxZ: landing.maxZ, y: 0, tag: 'entry:landing' });

  // Basamaklar: her biri avluya doğru bir rıht alçalır.
  for (let index = 0; index < entry.steps.length; index += 1) {
    const step = entry.steps[index];
    const depth = step.maxZ - step.minZ;
    const cz = (step.minZ + step.maxZ) / 2;
    const top = step.y;
    const below = index === entry.steps.length - 1 ? entry.yard.y : entry.steps[index + 1].y;
    const height = Math.max(0.05, top - below);
    parts.push(box('stone', [lcx, top - height / 2, cz], [lw, height, depth], { shadow: 'both' }));
    walkables.push({ minX: lcx - lw / 2, maxX: lcx + lw / 2, minZ: step.minZ, maxZ: step.maxZ, y: top, tag: `entry:step:${index + 1}` });
  }

  // Avlu (yürünebilir dış zemin): oyuncu dışarı çıktığında boşluğa düşmez.
  const yard = entry.yard;
  const yw = yard.maxX - yard.minX;
  const yd = yard.maxZ - yard.minZ;
  walkables.push({
    minX: yard.minX,
    maxX: yard.maxX,
    minZ: yard.minZ,
    maxZ: yard.maxZ,
    y: yard.y,
    tag: 'entry:yard'
  });
  parts.push(
    box('stone', [(yard.minX + yard.maxX) / 2, yard.y - 0.05, (yard.minZ + yard.maxZ) / 2], [yw, 0.1, yd], {
      shadow: 'receive'
    })
  );

  return { parts, walkables };
}

export function buildArchitecture(plan) {
  const walls = buildWalls(plan);
  const slabs = buildSlabs(plan);
  const stairs = buildStairs(plan);
  const roof = buildRoof(plan);
  const exterior = buildExterior(plan);
  const guards = buildGuards(plan);
  const skirting = buildSkirting(plan);
  const lighting = buildLighting(plan);
  const entry = buildEntry(plan);

  return {
    parts: [
      ...walls.parts,
      ...slabs.parts,
      ...stairs.parts,
      ...roof.parts,
      ...exterior.parts,
      ...guards.parts,
      ...skirting.parts,
      ...lighting.parts,
      ...entry.parts
    ],
    colliders: [...walls.colliders, ...stairs.colliders, ...roof.colliders, ...guards.colliders],
    walkables: [...slabs.walkables, ...stairs.walkables, ...entry.walkables],
    lights: [...lighting.lights, ...stairs.lights],
    signs: [...walls.signs, ...buildWayfindingSigns(plan)],
    roof: { y: roof.roofY, skylight: roof.skylight },
    stats: {
      partCount:
        walls.parts.length +
        slabs.parts.length +
        stairs.parts.length +
        roof.parts.length +
        exterior.parts.length +
        guards.parts.length +
        skirting.parts.length +
        lighting.parts.length +
        entry.parts.length,
      colliderCount: walls.colliders.length + stairs.colliders.length + roof.colliders.length + guards.colliders.length,
      walkableCount: slabs.walkables.length + stairs.walkables.length + entry.walkables.length,
      lightCount: lighting.lights.length + stairs.lights.length
    }
  };
}

export function cameraSettings() {
  return { fov: CAMERA.fov, near: CAMERA.near, far: CAMERA.far };
}

export { subtractRects };
