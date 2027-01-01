/**
 * MOBİLYA YERLEŞİMİ — oda oda deklaratif yerleşim.
 *
 * Kurallar:
 * - Mobilya ayak izleri duvar içine girmez (oda iç sınırları duvar kalınlığından türetilir).
 * - Kapı süpürme alanları boş bırakılır (kapı açılıp kapanabilmelidir).
 * - Dolaşım koridorları ve oda girişleri kapatılmaz.
 * - Aynı mobilya birden çok odada aynı parametrelerle üretilir; sahne deterministiktir.
 */

import { seededRandom } from '../core/math.js';

const rand = seededRandom(9127);

function itemFootprint(item) {
  const rot = item.rotY || 0;
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  const w = swap ? item.d : item.w;
  const d = swap ? item.w : item.d;
  return {
    minX: item.x - w / 2,
    maxX: item.x + w / 2,
    minZ: item.z - d / 2,
    maxZ: item.z + d / 2
  };
}

function overlaps(a, b, tolerance = 0.001) {
  return (
    a.minX < b.maxX - tolerance &&
    a.maxX > b.minX + tolerance &&
    a.minZ < b.maxZ - tolerance &&
    a.maxZ > b.minZ + tolerance
  );
}

function innerBounds(plan, floor, room) {
  const b = room.bounds;
  const findWall = (dir, line, a, b2) =>
    plan.walls.find(
      (wall) =>
        wall.floorId === floor.id &&
        wall.dir === dir &&
        Math.abs(wall.line - line) < 1e-3 &&
        wall.start <= a + 0.02 &&
        wall.end >= b2 - 0.02
    );
  const west = findWall('z', b.minX, b.minZ, b.maxZ);
  const east = findWall('z', b.maxX, b.minZ, b.maxZ);
  const north = findWall('x', b.minZ, b.minX, b.maxX);
  const south = findWall('x', b.maxZ, b.minX, b.maxX);
  return {
    minX: b.minX + (west ? west.thickness / 2 : 0.05),
    maxX: b.maxX - (east ? east.thickness / 2 : 0.05),
    minZ: b.minZ + (north ? north.thickness / 2 : 0.05),
    maxZ: b.maxZ - (south ? south.thickness / 2 : 0.05)
  };
}

function doorClearZones(plan, floor, room, inner) {
  const zones = [];
  const roomCenter = { x: (inner.minX + inner.maxX) / 2, z: (inner.minZ + inner.maxZ) / 2 };
  for (const door of plan.doors) {
    if (door.floorId !== floor.id) continue;
    if (door.type === 'passage') continue;
    const { x, z } = door.center;
    const swing = door.swingNormal;
    const nearX = Math.abs(x - inner.minX) < 0.4 || Math.abs(x - inner.maxX) < 0.4;
    const nearZ = Math.abs(z - inner.minZ) < 0.4 || Math.abs(z - inner.maxZ) < 0.4;
    if (!nearX && !nearZ) continue;
    if (x < inner.minX - 0.4 || x > inner.maxX + 0.4) continue;
    if (z < inner.minZ - 0.4 || z > inner.maxZ + 0.4) continue;

    // Kapı kanadı bu odaya doğru mu açılıyor?
    const toward = (roomCenter.x - x) * swing.x + (roomCenter.z - z) * swing.z;
    if (toward <= 0.05) continue;

    const depth = Math.max(1.15, door.width + 0.35);
    // Kanat yayı = kapı genişliği kadar; fazladan pay mobilyayı gereksiz kısıtlıyordu.
    const halfSpan = door.width / 2 + 0.04;
    if (nearX) {
      // Sağ/sol duvardaki kapı: alan oda içine doğru
      const inward = x < (inner.minX + inner.maxX) / 2 ? 1 : -1;
      const wall = inward > 0 ? inner.minX : inner.maxX;
      zones.push({
        minX: inward > 0 ? wall : wall - depth,
        maxX: inward > 0 ? wall + depth : wall,
        minZ: z - halfSpan,
        maxZ: z + halfSpan
      });
    } else {
      const inward = z < (inner.minZ + inner.maxZ) / 2 ? 1 : -1;
      const wall = inward > 0 ? inner.minZ : inner.maxZ;
      zones.push({
        minX: x - halfSpan,
        maxX: x + halfSpan,
        minZ: inward > 0 ? wall : wall - depth,
        maxZ: inward > 0 ? wall + depth : wall
      });
    }
  }
  return zones;
}

class Layout {
  constructor(plan) {
    this.plan = plan;
    this.items = [];
    this.warnings = [];
    this.counter = 0;
  }

  roomContext(floor, room) {
    const key = `${floor.id}:${room.id}`;
    this.contexts = this.contexts || new Map();
    if (!this.contexts.has(key)) {
      const inner = innerBounds(this.plan, floor, room);
      this.contexts.set(key, {
        inner,
        zones: doorClearZones(this.plan, floor, room, inner)
      });
    }
    return this.contexts.get(key);
  }

  add(floor, room, type, options) {
    const { inner, zones } = this.roomContext(floor, room);
    const item = {
      id: `fx-${this.counter += 1}`,
      type,
      floorId: floor.id,
      roomId: room.id,
      x: options.x,
      z: options.z,
      w: options.w ?? 0.6,
      d: options.d ?? 0.6,
      h: options.h ?? 1,
      rotY: options.rotY ?? 0,
      solid: options.solid !== false,
      allowOverlap: Boolean(options.allowOverlap),
      mount: Boolean(options.mount),
      lift: options.lift ?? null,
      opts: options.opts || null
    };
    const footprint = itemFootprint(item);
    if (item.solid) {
      if (footprint.minX < inner.minX - 0.02 || footprint.maxX > inner.maxX + 0.02 ||
          footprint.minZ < inner.minZ - 0.02 || footprint.maxZ > inner.maxZ + 0.02) {
        this.warnings.push({
          code: 'FURNITURE_OUTSIDE_ROOM',
          roomId: room.id,
          itemId: item.id,
          type,
          footprint
        });
        return null;
      }
      const blocked = zones.find((zone) => overlaps(footprint, zone, 0.01));
      if (blocked) {
        this.warnings.push({
          code: 'FURNITURE_IN_DOOR_SWING',
          roomId: room.id,
          itemId: item.id,
          type,
          footprint,
          zone: blocked
        });
        return null;
      }
      if (!item.allowOverlap) {
        const clash = this.items.find((other) => {
          if (!other.solid || other.allowOverlap || other.floorId !== floor.id) return false;
          return overlaps(footprint, itemFootprint(other), 0.01);
        });
        if (clash) {
          this.warnings.push({
            code: 'FURNITURE_OVERLAP',
            roomId: room.id,
            itemId: item.id,
            type,
            withItem: clash.type,
            footprint
          });
          return null;
        }
      }
    }
    this.items.push(item);
    return item;
  }

  orient(floor, room) {
    const { inner } = this.roomContext(floor, room);
    const centerX = (inner.minX + inner.maxX) / 2;
    const centerZ = (inner.minZ + inner.maxZ) / 2;
    const isWest = room.bounds.maxX <= 0;
    return {
      inner,
      centerX,
      centerZ,
      isWest,
      outerX: isWest ? inner.minX : inner.maxX,
      corridorX: isWest ? inner.maxX : inner.minX,
      towardRoom: isWest ? 1 : -1
    };
  }
}

// ---------------------------------------------------------------------------

function layoutStudentRoom(layout, floor, room) {
  const { inner, centerZ, isWest, outerX, corridorX, towardRoom } = layout.orient(floor, room);
  const cz = centerZ;
  // Oda derinliği 3.4 m'ye kadar küçülebildiği için mobilya aralıkları oda
  // ölçüsünden sınırlanır; sabit ±1.16 masayı duvarın dışına taşırıyordu.
  const halfZ = (inner.maxZ - inner.minZ) / 2;
  const deskOff = Math.max(0.62, Math.min(1.05, halfZ - 0.55));
  const bunkOff = Math.max(0.5, Math.min(0.99, halfZ - 0.6));
  const curtainOff = Math.max(0.45, Math.min(1.02, halfZ - 0.25));
  const bedDepth = 1.08;
  const bedX = outerX + towardRoom * 1.12;
  const bunkOpts = { rotY: isWest ? 0 : Math.PI };

  // Dar oda (<= 2.6 m): iki ranza yan yana sığmaz. Düzen: pencere ucunda tek
  // ranza, kuzey duvarında gardırop, güney duvarında iki çalışma masası; arada
  // kapıdan yatağa kesintisiz yürüme koridoru kalır.
  const narrow = inner.maxZ - inner.minZ < 2.6;
  if (narrow) {
    // Dar oda düzeni: ranza pencere duvarına ENİNE (odayı boydan boya kaplar),
    // iki masa kuzey duvarı boyunca, güney şerit yürüme koridoru olarak boş
    // kalır. Böylece kapıdan ranzaya ve masalara kesintisiz yol vardır.
    const bunkX = outerX + towardRoom * 0.52;
    layout.add(floor, room, 'bunk', {
      x: bunkX, z: cz, w: 2.0, d: 1.0, h: 1.58, rotY: isWest ? Math.PI / 2 : -Math.PI / 2
    });
    const deskXs = [1.65, 2.7];
    for (const dx of deskXs) {
      const deskX = outerX + towardRoom * dx;
      layout.add(floor, room, 'desk', {
        x: deskX, z: inner.minZ + 0.32, w: 0.95, d: 0.6, h: 0.78, rotY: 0
      });
      layout.add(floor, room, 'chair', {
        x: deskX, z: inner.minZ + 0.95, w: 0.5, d: 0.5, h: 0.95, rotY: 0
      });
      layout.add(floor, room, 'deskLamp', {
        x: deskX + towardRoom * 0.3, z: inner.minZ + 0.32, w: 0.2, d: 0.2, h: 0.42,
        lift: 0.79, solid: false, allowOverlap: true
      });
      layout.add(floor, room, 'poster', {
        x: deskX, z: inner.minZ + 0.03, w: 0.6, d: 0.03, h: 0.8,
        rotY: 0, solid: false, mount: true
      });
    }
    // Gardırop kapı yayının dışında: koridordan uzak uçta.
    layout.add(floor, room, 'wardrobe', {
      x: outerX + towardRoom * 3.85, z: inner.minZ + 0.32, w: 1.1, d: 0.58, h: 2.0, rotY: 0
    });
    layout.add(floor, room, 'slippers', {
      x: bunkX + towardRoom * 0.72, z: cz + 0.35, w: 0.34, d: 0.26, h: 0.07,
      rotY: isWest ? Math.PI / 2 : -Math.PI / 2, solid: false
    });
    layout.add(floor, room, 'backpack', {
      x: outerX + towardRoom * 1.35, z: inner.maxZ - 0.3, w: 0.34, d: 0.24, h: 0.46,
      rotY: 0, solid: false
    });
    layout.add(floor, room, 'wallShelf', {
      x: outerX + towardRoom * 2.5, z: inner.minZ + 0.1, w: 0.9, d: 0.18, h: 0.24,
      rotY: 0, lift: 1.34, solid: false, mount: true
    });
    layout.add(floor, room, 'curtain', {
      x: outerX + towardRoom * 0.05, z: cz, w: 1.5, d: 0.06, h: 1.75,
      rotY: isWest ? Math.PI / 2 : -Math.PI / 2, solid: false, mount: true
    });
    return;
  }

  // Geniş oda: iki ranza karşılıklı, iki masa koridor duvarında.
  const deskX = corridorX - towardRoom * 0.33;
  const chairX = corridorX - towardRoom * 0.9;
  for (const dz of [-bunkOff, bunkOff]) {
    layout.add(floor, room, 'bunk', {
      x: bedX, z: cz + dz, w: 2.0, d: bedDepth, h: 1.58, rotY: bunkOpts.rotY
    });
  }
  for (const dz of [-deskOff, deskOff]) {
    layout.add(floor, room, 'desk', {
      x: deskX, z: cz + dz, w: 0.95, d: 0.62, h: 0.78, rotY: isWest ? -Math.PI / 2 : Math.PI / 2
    });
    layout.add(floor, room, 'chair', {
      x: chairX, z: cz + dz, w: 0.5, d: 0.5, h: 0.95, rotY: isWest ? Math.PI / 2 : -Math.PI / 2
    });
  }

  const midX = (outerX + corridorX) / 2;
  layout.add(floor, room, 'wardrobe', {
    x: midX, z: inner.minZ + 0.32, w: 1.3, d: 0.6, h: 2.0, rotY: 0
  });
  layout.add(floor, room, 'shelf', {
    x: midX, z: inner.maxZ - 0.19, w: 1.3, d: 0.33, h: 1.7, rotY: Math.PI
  });
  layout.add(floor, room, 'rug', {
    x: midX - towardRoom * 0.3, z: cz, w: 2.2, d: 1.5, h: 0.03, solid: false
  });
  layout.add(floor, room, 'bin', {
    x: (outerX + corridorX) / 2 + towardRoom * 1.1, z: inner.minZ + 0.36, w: 0.34, d: 0.34, h: 0.62
  });

  const curtainRot = isWest ? Math.PI / 2 : -Math.PI / 2;
  for (const dz of [-curtainOff, curtainOff]) {
    layout.add(floor, room, 'curtain', {
      x: outerX + towardRoom * 0.05, z: cz + dz, w: 0.5, d: 0.06, h: 1.75,
      rotY: curtainRot, solid: false, mount: true
    });
  }
  layout.add(floor, room, 'noticeboard', {
    x: corridorX - towardRoom * 0.03, z: inner.minZ + 1.35, w: 1.1, d: 0.05, h: 0.8,
    rotY: isWest ? -Math.PI / 2 : Math.PI / 2, solid: false, mount: true
  });

  // --- Tur B: odalar artık gerçek ölçülerle döşeniyor ------------------------
  const facingCorridor = isWest ? -Math.PI / 2 : Math.PI / 2;
  // Masa lambası masanın ÜSTÜNDE durur (lift = masa tablası yüksekliği + 0.01).
  for (const dz of [-deskOff, deskOff]) {
    layout.add(floor, room, 'deskLamp', {
      x: deskX - towardRoom * 0.32, z: cz + dz, w: 0.22, d: 0.22, h: 0.42,
      lift: 0.79, solid: false, allowOverlap: true
    });
    // Masanın üstündeki duvarda poster.
    layout.add(floor, room, 'poster', {
      x: corridorX - towardRoom * 0.03, z: cz + dz, w: 0.62, d: 0.03, h: 0.84,
      rotY: facingCorridor, solid: false, mount: true
    });
  }
  // Ranza baş ucunun üstünde duvar rafı (ranza 1.58 m; raf 1.78 m'de).
  layout.add(floor, room, 'wallShelf', {
    x: outerX + towardRoom * 0.16, z: cz + 0.55, w: 0.78, d: 0.2, h: 0.26,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2, lift: 1.78, solid: false, mount: true
  });
  // Yatağın önünde terlik, dolabın yanında sırt çantası.
  layout.add(floor, room, 'slippers', {
    x: bedX + towardRoom * 0.62, z: cz - 1.52, w: 0.34, d: 0.26, h: 0.07,
    rotY: isWest ? 0 : Math.PI, solid: false
  });
  layout.add(floor, room, 'backpack', {
    x: midX + towardRoom * 0.92, z: inner.minZ + 0.34, w: 0.34, d: 0.2, h: 0.46,
    rotY: isWest ? 0 : 0, solid: false
  });
}

/**
 * OYUNCUNUN ODASI — 102 (ALAN 12)
 *
 * Standart öğrenci odası döşemesinin üzerine kişisel eşyalar eklenir: yastık,
 * battaniye, kitap, defter ve şarj kablosu. Hepsi dekoratif (solid: false) ve masa
 * üstünde/ranzada durur; dolaşımı kapatmaz.
 */
function layoutPlayerRoom(layout, floor, room) {
  layoutStudentRoom(layout, floor, room);
  const { inner, centerZ, isWest, outerX, corridorX, towardRoom } = layout.orient(floor, room);
  const cz = centerZ;
  const narrow = inner.maxZ - inner.minZ < 2.6;
  // Ranza merkezi oda derinliğine göre değişir; kişisel eşyalar da ondan türetilir.
  const bunkZ = narrow ? cz : cz - Math.max(0.5, Math.min(0.99, (inner.maxZ - inner.minZ) / 2 - 0.6));
  const bedX = outerX + towardRoom * (narrow ? 1.05 : 1.12);
  const lying = isWest ? Math.PI / 2 : -Math.PI / 2;

  layout.add(floor, room, 'pillow', {
    x: bedX, z: bunkZ - (narrow ? 0.28 : 0.36), w: 0.5, d: 0.3, h: 0.12,
    lift: 0.52, rotY: lying, solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'blanket', {
    x: bedX, z: bunkZ + (narrow ? 0.3 : 0.5), w: 0.86, d: 0.56, h: 0.14,
    lift: 0.535, rotY: lying, solid: false, allowOverlap: true
  });

  // Masanın üstünde kitap, defter ve şarj kablosu (dar odada ilk masa).
  const deskX = narrow ? outerX + towardRoom * 1.9 : corridorX - towardRoom * 0.33;
  const deskZ = narrow ? inner.maxZ - 0.33 : cz - 1.05;
  layout.add(floor, room, 'books', {
    x: deskX - towardRoom * 0.12, z: deskZ - 0.12, w: 0.24, d: 0.17,
    lift: 0.79, solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'notebook', {
    x: deskX + towardRoom * 0.02, z: deskZ + 0.12, w: 0.21, d: 0.26,
    lift: 0.79, solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'charger', {
    x: deskX + towardRoom * 0.3, z: deskZ - 0.1, w: 0.1, d: 0.16,
    lift: 0.79, solid: false, allowOverlap: true
  });
}

function layoutDining(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const cz = (inner.minZ + inner.maxZ) / 2;
  // Ev tipi düzen: 1.7 × 0.95 m ahşap masa + örtü, iki yana ikişer sandalye.
  // Satır konumları kapı yay alanlarına göre SEÇİLİR; sabit ızgara kapı önüne
  // masa düşürüp "duvara sıkışmış" görüntü üretiyordu.
  const { inner: roomInner, zones } = layout.roomContext(floor, room);
  const columns = [roomInner.minX + 1.6, roomInner.minX + 4.5];
  const tableW = 1.7;
  const tableD = 0.95;
  const clusterDepth = 2.4; // masa + iki sıra sandalye
  const clusterWidth = 1.9;

  const hitsZone = (x, z) =>
    zones.some(
      (zone) =>
        x + clusterWidth / 2 > zone.minX &&
        x - clusterWidth / 2 < zone.maxX &&
        z + clusterDepth / 2 > zone.minZ &&
        z - clusterDepth / 2 < zone.maxZ
    );

  const rows = [];
  for (let z = roomInner.minZ + 2.2; z <= roomInner.maxZ - 2.2; z += 2.6) {
    if (columns.every((x) => !hitsZone(x, z))) rows.push(z);
  }

  for (const x of columns) {
    for (const z of rows) {
      layout.add(floor, room, 'table', { x, z, w: tableW, d: tableD, h: 0.78 });
      // ALAN 08: her masada tabak, bardak, çatal-kaşık ve peçetelik bulunur.
      for (const dx of [-0.36, 0.36]) {
        layout.add(floor, room, 'tableware', {
          x: x + dx,
          z,
          w: 0.62,
          d: 0.34,
          h: 0.12,
          lift: 0.78,
          solid: false,
          allowOverlap: true
        });
      }
      // Baş sandalyeleri: hedef yoğunluk 48 sandalye / 8 masa (masa başına 6).
      for (const dx of [-(tableW / 2 + 0.32), tableW / 2 + 0.32]) {
        layout.add(floor, room, 'chair', {
          x: x + dx,
          z,
          w: 0.5,
          d: 0.5,
          h: 0.95,
          rotY: dx < 0 ? Math.PI / 2 : -Math.PI / 2
        });
      }
      for (const dz of [-0.72, 0.72]) {
        for (const dx of [-0.42, 0.42]) {
          layout.add(floor, room, 'chair', {
            x: x + dx,
            z: z + dz,
            w: 0.5,
            d: 0.5,
            h: 0.95,
            rotY: dz < 0 ? Math.PI : 0
          });
        }
      }
    }
  }

  layout.add(floor, room, 'counter', {
    x: (inner.minX + inner.maxX) / 2 + 0.2, z: inner.minZ + 0.38, w: 5.4, d: 0.72, h: 0.95
  });
  layout.add(floor, room, 'noticeboard', {
    x: inner.minX + 0.04, z: 2.6, w: 1.6, d: 0.05, h: 1.0, rotY: Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'plant', { x: inner.maxX - 0.5, z: inner.maxZ - 0.45, w: 0.8, d: 0.8, h: 1.5 });
  layout.add(floor, room, 'plant', { x: inner.minX + 0.6, z: inner.maxZ - 0.45, w: 0.8, d: 0.8, h: 1.4 });
  // Tek çöp kutusu: kuzey-doğu köşesi, masa ve bitki izlerinden uzak.
  // Bitkinin hemen kuzeyinde, masa sıralarının dışında tek çöp kutusu.
  layout.add(floor, room, 'bin', { x: inner.maxX - 0.42, z: inner.maxZ - 1.65, w: 0.34, d: 0.34, h: 0.62 });
  layout.add(floor, room, 'extinguisher', {
    x: inner.minX + 0.08, z: 8.3, w: 0.3, d: 0.25, h: 0.78, rotY: 0, solid: false, mount: true
  });
  // Tepsi kızağı servis bankosunun oyuncu tarafında; sebil ve ikinci çöp kutusu
  // salonun iki ucuna dağıtılır (tek noktada yığılma olmaz).
  layout.add(floor, room, 'trayRail', {
    x: (inner.minX + inner.maxX) / 2 + 0.2,
    z: inner.minZ + 1.05,
    w: 2.4,
    d: 0.45,
    h: 0.9,
    solid: false
  });
  layout.add(floor, room, 'waterDispenser', {
    x: inner.maxX - 0.3,
    z: inner.maxZ - 1.1,
    w: 0.42,
    d: 0.42,
    h: 1.05,
    rotY: -Math.PI / 2
  });

  void cz;
}

function layoutOffice(layout, floor, room, variant) {
  const { inner } = layout.orient(floor, room);
  const cz = (inner.minZ + inner.maxZ) / 2;
  // Kapı yay alanına eşya konmaz (kullanıcı: kapılar mobilyaya çarpmamalı).
  const { zones } = layout.roomContext(floor, room);
  const free = (x, z, w, d) =>
    !zones.some(
      (zone) => x + w / 2 > zone.minX && x - w / 2 < zone.maxX && z + d / 2 > zone.minZ && z - d / 2 < zone.maxZ
    );
  const placeFree = (type, candidates) => {
    for (const spec of candidates) {
      if (free(spec.x, spec.z, spec.w, spec.d)) {
        layout.add(floor, room, type, spec);
        return true;
      }
    }
    return false;
  };

  if (variant === 'director') {
    const deskX = inner.minX + 0.42;
    layout.add(floor, room, 'desk', { x: deskX, z: cz - 0.2, w: 1.7, d: 0.8, h: 0.78, rotY: Math.PI / 2 });
    layout.add(floor, room, 'chair', { x: deskX + 0.72, z: cz - 0.2, w: 0.5, d: 0.5, h: 0.98, rotY: Math.PI / 2 });
    for (const dz of [-0.85, 0.55]) {
      layout.add(floor, room, 'chair', { x: deskX + 1.65, z: cz + dz, w: 0.5, d: 0.5, h: 0.95, rotY: -Math.PI / 2 });
    }
    layout.add(floor, room, 'bookshelf', {
      x: (inner.minX + inner.maxX) / 2 + 0.2, z: inner.minZ + 0.2, w: 1.5, d: 0.34, h: 1.9
    });
    placeFree('wardrobe', [
      { x: inner.maxX - 0.65, z: inner.minZ + 1.35, w: 1.1, d: 0.6, h: 1.15, rotY: 0 },
      { x: inner.maxX - 0.65, z: inner.minZ + 0.4, w: 1.1, d: 0.6, h: 1.15, rotY: 0 },
      { x: inner.minX + 0.65, z: inner.maxZ - 0.35, w: 1.1, d: 0.6, h: 1.15, rotY: Math.PI }
    ]);
    placeFree('plant', [
      { x: inner.maxX - 0.55, z: inner.minZ + 0.55, w: 0.8, d: 0.8, h: 1.4 },
      { x: inner.minX + 0.55, z: inner.maxZ - 2.1, w: 0.8, d: 0.8, h: 1.4 }
    ]);
    layout.add(floor, room, 'rug', { x: (inner.minX + inner.maxX) / 2, z: cz, w: 2.4, d: 1.7, h: 0.02, solid: false });
    // ALAN 09: masa üstü isimlik ve duvar saati — oda kimliğini taşıyan iki işaret.
    layout.add(floor, room, 'nameplate', {
      x: deskX, z: cz - 0.2 - 0.28, w: 0.3, d: 0.12, h: 0.09,
      lift: 0.78, solid: false, allowOverlap: true, rotY: Math.PI / 2
    });
    layout.add(floor, room, 'wallClock', {
      x: inner.maxX - 0.04, z: cz + 0.4, w: 0.34, d: 0.06, h: 0.34,
      rotY: -Math.PI / 2, solid: false, mount: true
    });
    layout.add(floor, room, 'noticeboard', {
      x: inner.maxX - 0.04, z: inner.maxZ - 1.6, w: 1.1, d: 0.05, h: 0.8, rotY: -Math.PI / 2, solid: false, mount: true
    });
    return;
  }

  // Personel odası: üç çalışma masası
  const deskX = inner.minX + 0.4;
  for (let i = 0; i < 3; i += 1) {
    const z = inner.minZ + 1.0 + i * 1.1;
    layout.add(floor, room, 'desk', { x: deskX, z, w: 0.9, d: 0.65, h: 0.78, rotY: Math.PI / 2 });
    layout.add(floor, room, 'chair', { x: deskX + 0.95, z, w: 0.5, d: 0.5, h: 0.95, rotY: -Math.PI / 2 });
  }
  layout.add(floor, room, 'locker', {
    x: (inner.minX + inner.maxX) / 2, z: inner.minZ + 0.26, w: 1.8, d: 0.48, h: 1.85, rotY: 0
  });
  placeFree('counter', [
    { x: inner.maxX - 1.5, z: inner.maxZ - 0.4, w: 1.6, d: 0.6, h: 0.9, rotY: Math.PI },
    { x: inner.maxX - 1.5, z: inner.minZ + 1.9, w: 1.6, d: 0.6, h: 0.9, rotY: 0 }
  ]);
  placeFree('plant', [
    { x: inner.maxX - 0.5, z: inner.minZ + 0.6, w: 0.8, d: 0.8, h: 1.4 },
    { x: inner.maxX - 0.5, z: inner.minZ + 1.6, w: 0.8, d: 0.8, h: 1.4 }
  ]);
  layout.add(floor, room, 'noticeboard', {
    x: inner.maxX - 0.04, z: inner.minZ + 2.6, w: 1.2, d: 0.05, h: 0.85, rotY: -Math.PI / 2, solid: false, mount: true
  });
  // ALAN 09: askılık ve duvar saati personel odasını müdür odasından ayırır.
  placeFree('coatRack', [
    { x: inner.maxX - 0.45, z: inner.maxZ - 0.5, w: 0.44, d: 0.44, h: 1.75 },
    { x: inner.maxX - 0.45, z: inner.minZ + 1.35, w: 0.44, d: 0.44, h: 1.75 }
  ]);
  layout.add(floor, room, 'wallClock', {
    x: inner.maxX - 0.04, z: inner.minZ + 1.0, w: 0.34, d: 0.06, h: 0.34,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
}

function layoutLounge(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;
  layout.add(floor, room, 'couch', { x: cx, z: inner.maxZ - 0.62, w: 2.35, d: 1.05, h: 0.98, rotY: Math.PI });
  layout.add(floor, room, 'armchair', { x: cx - 1.5, z: inner.minZ + 0.6, w: 0.95, d: 0.9, h: 0.95, rotY: Math.PI });
  layout.add(floor, room, 'armchair', { x: cx + 1.5, z: inner.minZ + 0.6, w: 0.95, d: 0.9, h: 0.95, rotY: Math.PI });
  layout.add(floor, room, 'coffeeTable', { x: cx, z: inner.maxZ - 2.0, w: 1.2, d: 0.65, h: 0.45 });
  layout.add(floor, room, 'rug', { x: cx, z: inner.maxZ - 2.0, w: 3.0, d: 2.2, h: 0.02, solid: false });
  layout.add(floor, room, 'bookshelf', { x: inner.minX + 0.2, z: inner.minZ + 1.6, w: 1.5, d: 0.34, h: 1.9, rotY: Math.PI / 2 });
  layout.add(floor, room, 'plant', { x: inner.maxX - 0.5, z: inner.minZ + 0.6, w: 0.8, d: 0.8, h: 1.5 });
  layout.add(floor, room, 'noticeboard', {
    x: inner.minX + 0.04, z: inner.maxZ - 3.9, w: 1.0, d: 0.05, h: 0.75, rotY: Math.PI / 2, solid: false, mount: true
  });
}

function layoutWetRoom(layout, floor, room, variant) {
  const { inner } = layout.orient(floor, room);

  if (variant === 'bath') {
    // Banyo bloğu: giriş aksi (x < 2.6) boş kalır. Duşlar doğu duvarında,
    // WC kabinleri kuzeyde, lavabolar güneyde toplanır; hepsi tek kapının arkasında.
    for (const z of [inner.minZ + 1.15, inner.minZ + 2.55]) {
      layout.add(floor, room, 'shower', {
        x: inner.maxX - 0.65, z, w: 1.24, d: 1.02, h: 2.2, rotY: -Math.PI / 2
      });
    }
    for (const x of [inner.minX + 2.1, inner.minX + 3.45]) {
      layout.add(floor, room, 'stall', { x, z: inner.minZ + 0.55, w: 1.2, d: 1.1, h: 2.05, rotY: Math.PI });
      layout.add(floor, room, 'toilet', {
        x, z: inner.minZ + 0.42, w: 0.5, d: 0.65, h: 1.1, rotY: Math.PI, allowOverlap: true
      });
    }
    for (const x of [inner.minX + 2.1, inner.minX + 3.2]) {
      layout.add(floor, room, 'sink', { x, z: inner.maxZ - 0.28, w: 0.62, d: 0.44, h: 1.05, rotY: 0 });
      layout.add(floor, room, 'mirror', {
        x, z: inner.maxZ - 0.03, w: 0.55, h: 0.8, rotY: 0, solid: false, mount: true
      });
    }
    layout.add(floor, room, 'mopSink', { x: inner.maxX - 0.55, z: inner.maxZ - 0.5, w: 0.6, d: 0.5, h: 0.7 });
    layout.add(floor, room, 'bin', { x: inner.minX + 0.45, z: inner.minZ + 0.5, w: 0.34, d: 0.34, h: 0.62 });
    return;
  }

  // Giriş katı tuvalet / lavabo
  const stallDepth = 1.5;
  // Küçük ıslak hacim (12. sınıf kanat tuvaleti 3 m derinliğinde): tek kabin,
  // tek lavabo+ayna; sabit z listesi buraya sığmıyordu (lavabolar hiç üretilmiyordu).
  const depth = inner.maxZ - inner.minZ;
  if (depth < 4.5) {
    const stallDepthSmall = inner.maxX - inner.minX - 0.85;
    layout.add(floor, room, 'stall', {
      x: inner.minX + 0.62, z: inner.minZ + 1.35, w: 1.2, d: 1.2, h: 2.05, rotY: Math.PI / 2
    });
    layout.add(floor, room, 'toilet', {
      x: inner.minX + 0.42, z: inner.minZ + 1.35, w: 0.5, d: 0.65, h: 1.1, rotY: Math.PI / 2, allowOverlap: true
    });
    layout.add(floor, room, 'sink', {
      x: inner.maxX - 0.28, z: inner.maxZ - 0.75, w: 0.62, d: 0.44, h: 1.05, rotY: -Math.PI / 2
    });
    layout.add(floor, room, 'mirror', {
      x: inner.maxX - 0.02, z: inner.maxZ - 0.75, w: 0.55, h: 0.8, rotY: -Math.PI / 2, solid: false, mount: true
    });
    layout.add(floor, room, 'mopSink', { x: inner.minX + 0.55, z: inner.maxZ - 0.55, w: 0.6, d: 0.5, h: 0.7, rotY: Math.PI / 2 });
    layout.add(floor, room, 'paperTowel', {
      x: inner.maxX - 0.06, z: inner.maxZ - 1.9, w: 0.3, d: 0.2, h: 1.35, rotY: -Math.PI / 2, solid: false, mount: true
    });
    layout.add(floor, room, 'bin', { x: inner.maxX - 0.75, z: inner.maxZ - 1.9, w: 0.34, d: 0.34, h: 0.62 });
    if (stallDepthSmall > 0) {
      // Kabin derinliği oda genişliğinden türetilir; dar odada kısalır.
    }
    return;
  }

  const stallZ = [inner.minZ + 2.0, inner.minZ + 3.25, inner.minZ + 4.5, inner.minZ + 5.75];
  for (const z of stallZ) {
    if (z > inner.maxZ - 0.6) continue;
    layout.add(floor, room, 'stall', {
      x: inner.minX + stallDepth / 2, z, w: 1.25, d: stallDepth, h: 2.05, rotY: Math.PI / 2
    });
    layout.add(floor, room, 'toilet', {
      x: inner.minX + 0.42, z, w: 0.5, d: 0.65, h: 1.1, rotY: Math.PI / 2, allowOverlap: true
    });
  }

  const sinkZ = [inner.minZ + 3.3, inner.minZ + 4.1, inner.minZ + 4.9, inner.minZ + 5.7];
  for (const z of sinkZ) {
    if (z > inner.maxZ - 0.5) continue;
    layout.add(floor, room, 'sink', { x: inner.maxX - 0.28, z, w: 0.62, d: 0.44, h: 1.05, rotY: -Math.PI / 2 });
    layout.add(floor, room, 'mirror', {
      x: inner.maxX - 0.02, z, w: 0.55, d: 0.06, h: 0.8, rotY: -Math.PI / 2, solid: false, mount: true
    });
  }

  layout.add(floor, room, 'mopSink', { x: inner.minX + 2.1, z: inner.maxZ - 0.5, w: 0.62, d: 0.52, h: 0.7 });
  // Küçük ıslak hacimlerde (12. sınıf tuvaleti gibi) sabit z değerleri duvarın
  // dışına taşıyordu; konum oda derinliğine göre sınırlanır.
  layout.add(floor, room, 'paperTowel', {
    x: inner.maxX - 0.06, z: Math.min(inner.minZ + 3.6, inner.maxZ - 0.5), w: 0.3, d: 0.2, h: 1.35,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'bin', {
    x: inner.maxX - 0.9, z: Math.min(inner.minZ + 3.9, inner.maxZ - 0.75), w: 0.34, d: 0.34, h: 0.62
  });
  layout.add(floor, room, 'bench', {
    x: (inner.minX + inner.maxX) / 2 + 0.4, z: inner.maxZ - 0.35, w: 1.4, d: 0.42, h: 0.46, rotY: Math.PI
  });
}


/** Giriş holü: paspas, ayakkabılık, duvar panosu — kimlik: ince giriş bölümü. */
function layoutVestibule(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  layout.add(floor, room, 'rug', {
    x: (inner.minX + inner.maxX) / 2,
    z: inner.minZ + 0.55,
    w: 1.5,
    d: 0.8,
    h: 0.012,
    lift: 0.012,
    solid: false,
    allowOverlap: true
  });
  layout.add(floor, room, 'noticeboard', {
    x: inner.minX + 0.04,
    z: (inner.minZ + inner.maxZ) / 2,
    w: 0.9,
    d: 0.05,
    h: 0.7,
    rotY: Math.PI / 2,
    solid: false,
    mount: true
  });
  layout.add(floor, room, 'extinguisher', {
    x: inner.maxX - 0.06,
    z: inner.minZ + 0.35,
    w: 0.3,
    d: 0.25,
    h: 0.8,
    rotY: -Math.PI / 2,
    solid: false,
    mount: true
  });
}

/**
 * YEMEKHANE LAVABOSU (kullanıcı tarifi: koridorun solunda, personel odasından
 * sonra, tuvaletten önce). El yıkama tezgâhı + ayna + bulaşık/servis rafı.
 */
function layoutDishwash(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const midZ = (inner.minZ + inner.maxZ) / 2;

  // Kapı doğu duvarında (koridor tarafı, orta hizada): o bölge boş bırakılır.
  // El yıkama tezgâhı batı duvarında, bulaşık/servis bankosu kuzey duvarında.
  for (const dz of [-0.95, 0, 0.95]) {
    layout.add(floor, room, 'sink', {
      x: inner.minX + 0.28, z: midZ + dz, w: 0.62, d: 0.44, h: 1.05, rotY: Math.PI / 2
    });
    layout.add(floor, room, 'mirror', {
      x: inner.minX + 0.02, z: midZ + dz, w: 0.55, d: 0.04, h: 0.8, rotY: Math.PI / 2, solid: false, mount: true
    });
  }
  layout.add(floor, room, 'counter', {
    x: (inner.minX + inner.maxX) / 2 - 0.4, z: inner.minZ + 0.42, w: 2.2, d: 0.72, h: 0.95
  });
  layout.add(floor, room, 'mopSink', {
    x: inner.maxX - 0.6, z: inner.minZ + 0.6, w: 0.6, d: 0.5, h: 0.75, rotY: -Math.PI / 2
  });
  layout.add(floor, room, 'bin', { x: inner.maxX - 1.15, z: inner.maxZ - 0.55, w: 0.34, d: 0.34, h: 0.62 });
  layout.add(floor, room, 'paperTowel', {
    x: inner.minX + 0.06, z: midZ - 1.55, w: 0.3, d: 0.2, h: 1.3, rotY: Math.PI / 2, solid: false, mount: true
  });
}

/**
 * ORTAK BANYO VE TUVALET BLOĞU (1. ve 2. kat — kullanıcı tarifi).
 *
 * Girişten içeri girince hemen yanında çamaşır makinesi; oradan sağa dönülür.
 * Sağda sırayla üç banyo (duş kabini), yanlarında üç tuvalet kabini; solda üç
 * el yıkama alanı (lavabo + ayna). Bölümler birbirinden ayrıdır: duş ve WC
 * kabinleri kendi panelleriyle, lavabolar tezgâhla bölünür.
 */
function layoutWetBlock(layout, floor, room) {
  // Koridor duvarı ile uzak duvar ayırt edilir: batı odasında koridor doğuda,
  // doğu odasında batıdadır. Lavabolar her zaman KORİDORDAN UZAK duvara,
  // çamaşır makinesi girişin yanına gelir; böylece kapı önü boş kalır.
  const { inner, isWest } = layout.orient(floor, room);
  const inward = isWest ? 1 : -1;
  const doorWallX = isWest ? inner.maxX : inner.minX;
  const farWallX = isWest ? inner.minX : inner.maxX;

  // Çamaşır makinesi: kapı yayının dışında, bloğun güney ucunda.
  layout.add(floor, room, 'washingMachine', {
    x: doorWallX - inward * 0.45, z: inner.maxZ - 0.5, w: 0.62, d: 0.62, h: 0.88
  });

  // Üç banyo (duş kabini) kuzey duvarı boyunca; kapı yayı boş kalacak şekilde
  // ilk kabin kapıdan 1.9 m uzakta başlar.
  for (const step of [2.85, 4.1]) {
    layout.add(floor, room, 'shower', {
      x: doorWallX - inward * step, z: inner.minZ + 0.56, w: 1.1, d: 1.1, h: 2.2, rotY: Math.PI
    });
  }

  // Banyoların hemen yanında üç tuvalet kabini: güney duvarı.
  // Kabinler kapı yayının dışında kalacak şekilde koridordan uzak yarıya dizilir.
  const stallZ = inner.maxZ - 0.66;
  for (const step of [2.2, 3.45, 4.7]) {
    const x = doorWallX - inward * step;
    layout.add(floor, room, 'stall', { x, z: stallZ, w: 1.2, d: 1.3, h: 2.05, rotY: 0 });
    layout.add(floor, room, 'toilet', {
      x, z: stallZ + 0.25, w: 0.5, d: 0.65, h: 1.1, rotY: 0, allowOverlap: true
    });
  }

  // Üç ayrı el yıkama alanı: koridordan uzak duvar.
  const sinkRot = isWest ? Math.PI / 2 : -Math.PI / 2;
  for (const dz of [1.25, 1.9, 2.55]) {
    const z = inner.minZ + dz;
    layout.add(floor, room, 'sink', {
      x: farWallX + inward * 0.3, z, w: 0.62, d: 0.46, h: 1.05, rotY: sinkRot
    });
    layout.add(floor, room, 'mirror', {
      x: farWallX + inward * 0.03, z, w: 0.55, d: 0.04, h: 0.8, rotY: sinkRot, solid: false, mount: true
    });
  }

  layout.add(floor, room, 'mopSink', {
    x: farWallX + inward * 0.3, z: inner.minZ + 0.5, w: 0.55, d: 0.5, h: 0.7, rotY: sinkRot
  });
  layout.add(floor, room, 'paperTowel', {
    x: doorWallX - inward * 0.06, z: inner.maxZ - 1.6, w: 0.3, d: 0.2, h: 1.3,
    rotY: isWest ? -Math.PI / 2 : Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'bin', {
    x: doorWallX - inward * 1.35, z: inner.maxZ - 0.34, w: 0.34, d: 0.34, h: 0.62
  });
}

function layoutStudy(layout, floor, room) {
  const { inner, isWest } = layout.orient(floor, room);
  const doorWallX = isWest ? inner.maxX : inner.minX;
  const width = inner.maxX - inner.minX;
  const depth = inner.maxZ - inner.minZ;
  const doorZ = (inner.minZ + inner.maxZ) / 2;

  // ETÜT SALONU (kullanıcı tarifi): duvar kenarlarında TEK KİŞİLİK çalışma
  // masaları, düzenli aralıklarla. Odanın çevresi masa halkası olarak döşenir;
  // ortada geniş dolaşım alanı kalır.
  const deskW = 0.95;
  const deskD = 0.6;
  const step = 1.5;
  const cornerGap = 1.55;
  const place = (x, z, rotY) => {
    layout.add(floor, room, 'studyTable', { x, z, w: deskW, d: deskD, h: 0.78, rotY });
    const nx = x + Math.sin(rotY) * 0.75;
    const nz = z + Math.cos(rotY) * 0.75;
    layout.add(floor, room, 'chair', { x: nx, z: nz, w: 0.48, d: 0.48, h: 0.92, rotY });
  };

  // Kuzey ve güney duvarları (kapı yok, kesintisiz sıra).
  for (let x = inner.minX + cornerGap; x <= inner.maxX - cornerGap + 1e-6; x += step) {
    place(x, inner.minZ + deskD / 2 + 0.07, 0);
    place(x, inner.maxZ - deskD / 2 - 0.07, Math.PI);
  }
  // Yan duvarlar: KORİDOR duvarında kapı önü boş bırakılır, karşı duvar dolu.
  const farRot = isWest ? Math.PI / 2 : -Math.PI / 2;
  const doorRot = isWest ? -Math.PI / 2 : Math.PI / 2;
  for (let z = inner.minZ + 2.2; z <= inner.maxZ - 2.2 + 1e-6; z += step) {
    layout.add(floor, room, 'studyTable', {
      x: doorWallX === inner.maxX ? inner.minX + deskD / 2 + 0.07 : inner.maxX - deskD / 2 - 0.07,
      z, w: deskW, d: deskD, h: 0.78, rotY: farRot
    });
    const nxTable = doorWallX === inner.maxX ? inner.minX + deskD / 2 + 0.82 : inner.maxX - deskD / 2 - 0.82;
    layout.add(floor, room, 'chair', { x: nxTable, z, w: 0.48, d: 0.48, h: 0.92, rotY: farRot });
    if (Math.abs(z - doorZ) < 1.6) continue;
    layout.add(floor, room, 'studyTable', {
      x: doorWallX === inner.maxX ? inner.maxX - deskD / 2 - 0.07 : inner.minX + deskD / 2 + 0.07,
      z, w: deskW, d: deskD, h: 0.78, rotY: doorRot
    });
    const nxDoor = doorWallX === inner.maxX ? inner.maxX - deskD / 2 - 0.82 : inner.minX + deskD / 2 + 0.82;
    layout.add(floor, room, 'chair', { x: nxDoor, z, w: 0.48, d: 0.48, h: 0.92, rotY: doorRot });
  }

  layout.add(floor, room, 'whiteboard', {
    x: (inner.minX + inner.maxX) / 2, z: inner.minZ + 0.05, w: 2.6, d: 0.06, h: 1.2,
    rotY: 0, solid: false, mount: true
  });
  // Kitaplıklar batı duvarının iki ucunda (masa halkasının dışında).
  for (const z of [inner.minZ + 0.95, inner.maxZ - 0.95]) {
    layout.add(floor, room, 'bookshelf', {
      x: inner.minX + 0.24, z, w: 1.3, d: 0.34, h: 1.9, rotY: Math.PI / 2
    });
  }
  layout.add(floor, room, 'noticeboard', {
    x: inner.maxX - 0.04, z: inner.minZ + Math.min(2.1, depth * 0.4), w: 1.2, d: 0.05, h: 0.85,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'wallClock', {
    x: inner.maxX - 0.04, z: inner.maxZ - Math.min(1.6, depth * 0.2), w: 0.36, d: 0.06, h: 0.36,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'waterDispenser', {
    x: inner.maxX - 0.42, z: inner.maxZ - 0.5, w: 0.4, d: 0.4, h: 1.05, rotY: -Math.PI / 2
  });
  layout.add(floor, room, 'plant', { x: inner.maxX - 0.55, z: inner.minZ + 0.55, w: 0.6, d: 0.6, h: 1.4 });
  layout.add(floor, room, 'bin', { x: inner.maxX - 1.15, z: inner.maxZ - 0.4, w: 0.34, d: 0.34, h: 0.62 });
  layout.add(floor, room, 'extinguisher', {
    x: inner.minX + 0.06, z: inner.maxZ - 1.5, w: 0.3, d: 0.25, h: 0.8,
    rotY: Math.PI / 2, solid: false, mount: true
  });
}

function layoutBasementRoom(layout, floor, room) {
  const { inner, isWest, outerX } = layout.orient(floor, room);
  // ALAN 06: bodrum bölmelerinin işlevi kullanıcı tarafından doğrulanmadı.
  // Bu yüzden depo, kazan/tank dairesi veya sığınak çağrıştıran eşya KONMAZ.
  // Yalnızca nötr güvenlik donanımı ve oturma elemanı bırakılır.
  layout.add(floor, room, 'bench', {
    x: (inner.minX + inner.maxX) / 2,
    z: inner.maxZ - 0.28,
    w: 1.5, d: 0.42, h: 0.46, rotY: Math.PI
  });
  layout.add(floor, room, 'extinguisher', {
    x: outerX + (isWest ? 0.06 : -0.06),
    z: inner.maxZ - 2.6,
    w: 0.3, d: 0.25, h: 0.78,
    solid: false,
    mount: true,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2
  });
}

/**
 * TENİS ODASI (ALAN 13)
 *
 * Masa, file, raket askısı, top sepeti, skor tabelası ve duvar koruması. Ölçüler
 * geçici: gerçek oda fotoğrafı olmadan "profesyonel saha standardı" iddia edilmez.
 */
function layoutTennis(layout, floor, room) {
  const { inner, zones } = layout.roomContext(floor, room);
  const { isWest } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;
  const cz = (inner.minZ + inner.maxZ) / 2;
  // Masa odanın UZUN eksenine yerleştirilir; dar odada (2.8 m) sabit dönüş
  // masayı duvarın dışına taşırıyordu.
  const alongX = inner.maxX - inner.minX >= inner.maxZ - inner.minZ;
  // Masa kapıdan uzak uca yerleşir: dar odada kapı yayı masaya çarpmasın.
  const tableX = alongX ? (isWest ? inner.minX + 1.98 : inner.maxX - 1.98) : cx;
  layout.add(floor, room, 'tableTennis', {
    x: tableX, z: cz, w: 2.74, d: 1.52, h: 0.76, rotY: alongX ? 0 : Math.PI / 2
  });
  // Bank masanın yanında, KORİDORDAN UZAK duvara yaslı (kapı önü boş kalır).
  layout.add(floor, room, 'bench', {
    x: (isWest ? inner.minX : inner.maxX) + (isWest ? 0.28 : -0.28),
    z: cz, w: 1.6, d: 0.42, h: 0.46, rotY: Math.PI / 2
  });
  layout.add(floor, room, 'scoreBoard', {
    x: inner.maxX - 0.06, z: cz, w: 0.9, d: 0.06, h: 0.6, rotY: -Math.PI / 2, solid: false, mount: true
  });
  // Top sepeti ve raketlik: masa ile kapı yayı arasındaki dar şeritte, duvarlara yaslı.
  const midX = isWest ? inner.minX + 3.75 : inner.maxX - 3.75;
  layout.add(floor, room, 'ballBasket', { x: midX, z: inner.minZ + 0.3, w: 0.4, d: 0.4, h: 0.35 });
  layout.add(floor, room, 'rackStand', { x: midX, z: inner.maxZ - 0.28, w: 0.5, d: 0.3, h: 1.1 });
  layout.add(floor, room, 'wallPad', {
    x: cx, z: inner.maxZ - 0.04, w: 2.4, d: 0.06, h: 1.4, solid: false, mount: true
  });
  layout.add(floor, room, 'extinguisher', {
    x: inner.minX + 0.06, z: inner.maxZ - 0.4, w: 0.3, d: 0.25, h: 0.78,
    rotY: Math.PI / 2, solid: false, mount: true
  });
  void zones;
}

/**
 * ÖĞRETMEN ODASI (ALAN 14)
 *
 * Yatak, komodin, masa, sandalye ve gardırop genel varlıklarla kurulur. Kişisel
 * belge, fotoğraf veya isim taşıyan hiçbir nesne eklenmez; oda varsayılan olarak
 * kilitli değildir ama görev bağlanana kadar dekoratif kalır.
 */
function layoutTeacherRoom(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;
  const cz = (inner.minZ + inner.maxZ) / 2;
  const narrow = inner.maxZ - inner.minZ < 2.6;
  if (narrow) {
    // Dar oda: yatak + komodin kuzey duvarında, masa + gardırop güney duvarında;
    // aralarında kesintisiz 0.8 m'lik yürüme şeridi kalır, kapı önü boş bırakılır.
    layout.add(floor, room, 'bed', {
      x: inner.minX + 1.05, z: inner.minZ + 0.42, w: 1.9, d: 0.84, h: 0.55, rotY: 0
    });
    layout.add(floor, room, 'nightstand', {
      x: inner.minX + 2.3, z: inner.minZ + 0.42, w: 0.42, d: 0.42, h: 0.55
    });
    layout.add(floor, room, 'desk', {
      x: inner.minX + 3.75, z: inner.maxZ - 0.31, w: 1.3, d: 0.58, h: 0.78
    });
    layout.add(floor, room, 'chair', {
      x: inner.minX + 3.75, z: inner.maxZ - 0.98, w: 0.5, d: 0.5, h: 0.95, rotY: 0
    });
    layout.add(floor, room, 'wardrobe', {
      x: inner.minX + 4.9, z: inner.minZ + 0.28, w: 0.95, d: 0.55, h: 2.0
    });
    layout.add(floor, room, 'wallClock', {
      x: inner.maxX - 0.04, z: inner.minZ + 0.35, w: 0.34, d: 0.06, h: 0.34,
      rotY: -Math.PI / 2, solid: false, mount: true
    });
    return;
  }

  // ALAN 22: masa kapının önüne denk geliyordu (kapı açılmıyor, oda içine
  // girilemiyordu). Masa kuzey duvara, dolap kuzeybatı köşesine çekildi;
  // kapının 1.5 m önü boş kalır.
  layout.add(floor, room, 'bed', { x: inner.maxX - 1.05, z: inner.minZ + 1.3, w: 1.0, d: 2.0, h: 0.55, rotY: Math.PI / 2 });
  layout.add(floor, room, 'nightstand', { x: inner.maxX - 1.05, z: inner.minZ + 2.6, w: 0.45, d: 0.45, h: 0.55 });
  layout.add(floor, room, 'desk', { x: cx - 0.2, z: inner.minZ + 0.45, w: 1.5, d: 0.7, h: 0.78 });
  layout.add(floor, room, 'chair', { x: cx - 0.2, z: inner.minZ + 1.15, w: 0.5, d: 0.5, h: 0.95, rotY: Math.PI });
  layout.add(floor, room, 'wardrobe', { x: inner.minX + 0.7, z: inner.minZ + 0.45, w: 1.2, d: 0.6, h: 2.0 });
  layout.add(floor, room, 'wallClock', {
    x: inner.maxX - 0.04, z: cz, w: 0.34, d: 0.06, h: 0.34, rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'plant', { x: inner.minX + 0.5, z: inner.maxZ - 0.5, w: 0.7, d: 0.7, h: 1.3 });
}

/**
 * 12. SINIF ODASI (2. kat, geçici konum)
 *
 * Tek büyük derslik: kuzey duvarında yazı tahtası, önünde öğretmen masası,
 * sıralar tahtaya bakar biçimde düzenli ızgarada. Koridor kapısının önü boş
 * bırakılır (1 m'lik manevra şeridi).
 */
function layoutClassroom(layout, floor, room) {
  const { inner, isWest } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;
  const doorZ = (inner.minZ + inner.maxZ) / 2;
  const doorWallX = isWest ? inner.maxX : inner.minX;
  const inward = isWest ? -1 : 1;

  layout.add(floor, room, 'whiteboard', {
    x: cx, z: inner.minZ + 0.05, w: 3.2, d: 0.06, h: 1.3, rotY: 0, solid: false, mount: true
  });
  layout.add(floor, room, 'desk', {
    x: cx, z: inner.minZ + 1.15, w: 1.5, d: 0.65, h: 0.78, rotY: 0
  });
  layout.add(floor, room, 'chair', {
    x: cx, z: inner.minZ + 1.85, w: 0.5, d: 0.5, h: 0.95, rotY: Math.PI
  });

  // Sıra ızgarası: 4 kolon × 5 sıra; koridor duvarına 1.55 m manevra payı.
  const columns = 3;
  const rows = 5;
  const firstX = doorWallX + inward * 2.35;
  const stepX = 1.2;
  const firstZ = inner.minZ + 2.9;
  const stepZ = 1.55;
  for (let c = 0; c < columns; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      const x = firstX + inward * c * stepX;
      const z = firstZ + r * stepZ;
      if (z + 0.75 > inner.maxZ - 0.4) continue;
      layout.add(floor, room, 'desk', { x, z, w: 0.95, d: 0.55, h: 0.76, rotY: 0 });
      layout.add(floor, room, 'chair', { x, z: z + 0.72, w: 0.46, d: 0.46, h: 0.92, rotY: Math.PI });
    }
  }

  layout.add(floor, room, 'bookshelf', {
    x: inner.minX + 0.28, z: inner.minZ + 1.2, w: 1.2, d: 0.34, h: 1.9, rotY: Math.PI / 2
  });
  layout.add(floor, room, 'noticeboard', {
    x: inner.maxX - 0.04, z: inner.maxZ - 1.4, w: 1.2, d: 0.05, h: 0.85,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'wallClock', {
    x: inner.maxX - 0.04, z: inner.minZ + 1.6, w: 0.36, d: 0.06, h: 0.36,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'waterDispenser', {
    x: inner.maxX - 0.45, z: inner.maxZ - 0.55, w: 0.4, d: 0.4, h: 1.05, rotY: -Math.PI / 2
  });
  layout.add(floor, room, 'bin', { x: inner.maxX - 1.3, z: inner.maxZ - 0.5, w: 0.34, d: 0.34, h: 0.62 });
  layout.add(floor, room, 'extinguisher', {
    x: inner.minX + 0.06, z: doorZ + 1.6, w: 0.3, d: 0.25, h: 0.8,
    rotY: Math.PI / 2, solid: false, mount: true
  });
}

function layoutCorridor(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;
  const length = inner.maxZ - inner.minZ;

  if (floor.id === 'ground') {
    const { zones } = layout.roomContext(floor, room);
    // Kapı yay alanına mobilya koymak yasak (kullanıcı: "kapılar açılırken
    // mobilyalara çarpmamalı"). Aday konumlar sırayla denenir.
    const free = (x, z, w, d) =>
      !zones.some(
        (zone) =>
          x + w / 2 > zone.minX && x - w / 2 < zone.maxX && z + d / 2 > zone.minZ && z - d / 2 < zone.maxZ
      );
    const placed = [];
    const tryAdd = (type, spec) => {
      if (!free(spec.x, spec.z, spec.w, spec.d)) return false;
      layout.add(floor, room, type, spec);
      placed.push(type);
      return true;
    };

    // Koridora girince SAĞDA (doğu duvarında) konsol masa: kullanıcı tarifi.
    // Koridor 2.3 m; masa duvara yaslanır, yürüme genişliği bozulmaz.
    for (const z of [12.4, 13.0, 11.1]) {
      if (tryAdd('table', { x: inner.maxX - 0.32, z, w: 0.6, d: 1.1, h: 0.8 })) break;
    }

    // Dolaplar: doğu duvarı boyunca, kapı yaylarından uzak konumlar.
    let lockers = 0;
    for (const z of [-4.6, -2.6, 0.4, 2.4, 6.2]) {
      if (lockers >= 2) break;
      if (tryAdd('locker', { x: inner.maxX - 0.24, z, w: 1.8, d: 0.48, h: 1.85, rotY: -Math.PI / 2 })) lockers += 1;
    }

    // Duvar bankı (batı): kapı yayı olmayan ilk uygun yer.
    for (const z of [6.6, 10.2, 12.0]) {
      if (tryAdd('bench', { x: inner.minX + 0.24, z, w: 1.2, d: 0.42, h: 0.46, rotY: Math.PI / 2 })) break;
    }

    layout.add(floor, room, 'noticeboard', {
      x: inner.maxX - 0.04, z: inner.maxZ - 2.3, w: 1.5, d: 0.05, h: 0.9,
      rotY: -Math.PI / 2, solid: false, mount: true
    });
    layout.add(floor, room, 'extinguisher', {
      x: inner.minX + 0.06, z: 9.6, w: 0.3, d: 0.25, h: 0.8,
      rotY: Math.PI / 2, solid: false, mount: true
    });
    for (const z of [inner.minZ + 0.8, 10.4, 5.2]) {
      if (tryAdd('plant', { x: inner.minX + 0.42, z, w: 0.55, d: 0.55, h: 1.2 })) continue;
    }
    void cx;
    return;
  }

  const { zones } = layout.roomContext(floor, room);
  const free = (x, z, w, d) =>
    !zones.some(
      (zone) => x + w / 2 > zone.minX && x - w / 2 < zone.maxX && z + d / 2 > zone.minZ && z - d / 2 < zone.maxZ
    );

  layout.add(floor, room, 'noticeboard', {
    x: inner.minX + 0.04, z: inner.minZ + 1.0, w: 1.0, d: 0.05, h: 0.75,
    rotY: Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'extinguisher', {
    x: inner.maxX - 0.06, z: inner.maxZ - 3.4, w: 0.3, d: 0.25, h: 0.8,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  // Saksılar kapı yaylarından uzak köşelere: koridor darsa kapı önü kapanmasın.
  const plantSpots = [
    [inner.maxX - 0.34, inner.maxZ - 0.34],
    [inner.minX + 0.34, inner.maxZ - 0.34],
    [inner.maxX - 0.34, inner.minZ + 1.2],
    [inner.minX + 0.34, inner.minZ + 1.2]
  ];
  // Koridor 2.6 m'den darsa yürüme şeridi tümüyle gerekli: yerde saksı
  // bırakılmaz, aksi halde oyuncu koridoru dolaşamaz.
  const roomy = inner.maxX - inner.minX >= 2.6;
  let planted = 0;
  const wanted = roomy ? (length > 12 ? 2 : 1) : 0;
  for (const [x, z] of plantSpots) {
    if (planted >= wanted) break;
    if (!free(x, z, 0.55, 0.55)) continue;
    layout.add(floor, room, 'plant', { x, z, w: 0.5, d: 0.5, h: planted === 0 ? 1.25 : 1.2 });
    planted += 1;
  }
}

function layoutHall(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;

  layout.add(floor, room, 'bench', {
    x: inner.minX + 1.4, z: inner.minZ + 0.28, w: 1.8, d: 0.45, h: 0.48, rotY: 0
  });
  layout.add(floor, room, 'bench', {
    x: inner.maxX - 1.4, z: inner.minZ + 0.28, w: 1.8, d: 0.45, h: 0.48, rotY: 0
  });
  layout.add(floor, room, 'plant', { x: inner.minX + 0.5, z: inner.maxZ - 0.55, w: 0.75, d: 0.75, h: 1.45 });
  layout.add(floor, room, 'plant', { x: inner.maxX - 0.5, z: inner.maxZ - 0.55, w: 0.75, d: 0.75, h: 1.45 });
  layout.add(floor, room, 'noticeboard', {
    x: cx, z: inner.minZ + 0.04, w: 2.2, d: 0.05, h: 0.95, rotY: 0, solid: false, mount: true
  });
  layout.add(floor, room, 'extinguisher', {
    x: inner.maxX - 2.4, z: inner.minZ + 0.06, w: 0.3, d: 0.25, h: 0.8, solid: false, mount: true
  });
  // Koridor saati: ders programı/etüt saatleri için.
  layout.add(floor, room, 'wallClock', {
    x: cx - 2.3, z: inner.minZ + 0.05, w: 0.36, d: 0.06, h: 0.36,
    rotY: 0, solid: false, mount: true
  });
  layout.add(floor, room, 'waterDispenser', {
    x: inner.maxX - 0.26, z: inner.minZ + 1.45, w: 0.4, d: 0.4, h: 1.05,
    rotY: -Math.PI / 2
  });
}

function layoutStair(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  layout.add(floor, room, 'extinguisher', {
    x: inner.minX + 0.06, z: inner.maxZ - 0.3, w: 0.3, d: 0.25, h: 0.8,
    rotY: Math.PI / 2, solid: false, mount: true
  });
}

// ---------------------------------------------------------------------------

export function buildFurnitureLayout(plan) {
  const layout = new Layout(plan);

  for (const floor of plan.floors) {
    for (const room of floor.rooms) {
      if (room.id === 'l1-room-102' || room.id === 'l2-room-102') {
        layoutPlayerRoom(layout, floor, room);
        continue;
      }
      if (room.id.includes('-room-') && room.label) {
        layoutStudentRoom(layout, floor, room);
        continue;
      }
      switch (room.id) {
        case 'g-dining':
          layoutDining(layout, floor, room);
          break;
        case 'g-director':
          layoutOffice(layout, floor, room, 'director');
          break;
        case 'g-staff':
          layoutOffice(layout, floor, room, 'staff');
          break;
        case 'g-vestibule':
          layoutVestibule(layout, floor, room);
          break;
        case 'g-wc':
          layoutWetRoom(layout, floor, room, 'wc');
          break;
        case 'g-wash':
          layoutDishwash(layout, floor, room);
          break;
        case 'l1-wet':
          layoutWetBlock(layout, floor, room);
          break;
        case 'l2-wet':
          // 2. kattaki blok 1. katla aynı düzende (kullanıcı kuralı).
          layoutWetBlock(layout, floor, room);
          break;
        case 'l1-study':
        case 'l2-study':
          layoutStudy(layout, floor, room);
          break;
        case 'l1-tennis':
        case 'l2-tennis':
          layoutTennis(layout, floor, room);
          break;
        case 'l1-teacher':
        case 'l2-teacher':
          layoutTeacherRoom(layout, floor, room);
          break;
        case 'l2-g12':
          layoutClassroom(layout, floor, room);
          break;

        case 'b-open':
          layoutBasementRoom(layout, floor, room);
          break;
        case 'g-corridor':
        case 'level-1-corridor':
        case 'level-2-corridor':
        case 'b-corridor':
          layoutCorridor(layout, floor, room);
          break;
        case 'g-hall':
        case 'level-1-hall':
        case 'level-2-hall':
        case 'b-hall':
          layoutHall(layout, floor, room);
          break;
        default:
          if (room.kind === 'stair') layoutStair(layout, floor, room);
          break;
      }
    }
  }

  return { items: layout.items, warnings: layout.warnings };
}

export { innerBounds, doorClearZones, itemFootprint };
