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
  // KULLANICI KURALI (görev listesi 4): BÜTÜN öğrenci odaları aynı büyüklükte
  // (6.25 × 3.33 m ≈ 20.8 m²) ve AYNI mobilya düzeninde. Odada yalnızca:
  //   4 tek kişilik yatak (2 sağ + 2 sol uzun duvara yaslı, ranza YOK),
  //   2 iki gözlü dolap, 1 eski tip masa (girişte sol), 1 çöp (girişte sağ).
  // Raf/pano/kilim/terlik gibi dekor yok. Odanın ortasında kesintisiz yürüme
  // şeridi kalır; her yatağa bu şeritten yaklaşılır.
  const { inner, isWest, outerX, towardRoom } = layout.orient(floor, room);
  const doorWallX = isWest ? inner.maxX : inner.minX;
  const inward = -towardRoom; // kapıdan oda içine doğru
  const fromDoor = (o) => doorWallX + inward * o; // kapı duvarından uzaklık
  const fromFar = (o) => outerX + towardRoom * o; // uzak (dış) duvardan uzaklık
  const depth = inner.maxZ - inner.minZ;
  const width = inner.maxX - inner.minX;

  // 1) Dört yatak: ikisi kuzey (sağ) duvara, ikisi güney (sol) duvara yaslı.
  //    Baş uçları kapıdan uzak kısa duvarda; aralarında 0.17 m pay var.
  const bedW = 0.92;
  const bedL = 1.9;
  for (const bedX of [1.3, 3.37]) {
    for (const z of [inner.minZ + bedW / 2 + 0.03, inner.maxZ - bedW / 2 - 0.03]) {
      layout.add(floor, room, 'bed', {
        x: fromFar(bedX), z, w: bedL, d: bedW, h: 0.55, rotY: 0
      });
    }
  }

  // 2) Dolap A: kapıdan uzak kısa duvarın ortasında, yataklar arasında.
  layout.add(floor, room, 'wardrobe', {
    x: fromFar(0.31), z: (inner.minZ + inner.maxZ) / 2,
    w: 1.15, d: 0.58, h: 2.0, rotY: Math.PI / 2
  });

  // 3) Dolap B: karşıda, kapı yanındaki kuzey köşede (kapı yayının dışında).
  layout.add(floor, room, 'wardrobe', {
    x: fromDoor(1.2), z: inner.minZ + 0.32, w: 0.8, d: 0.58, h: 2.0, rotY: 0
  });

  // 4) Tek eski tip masa: girişte SOLDA (güney duvarı, kapı yayı dışında).
  layout.add(floor, room, 'desk', {
    x: fromDoor(0.85), z: inner.maxZ - 0.31, w: 1.0, d: 0.6, h: 0.78, rotY: 0
  });

  // 5) Çöp kutusu: girişte SAĞDA (kuzey duvarı).
  layout.add(floor, room, 'bin', {
    x: fromDoor(0.35), z: inner.minZ + 0.2, w: 0.34, d: 0.34, h: 0.62
  });
  void depth;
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
  const { inner, isWest, outerX, towardRoom } = layout.orient(floor, room);
  const pos = (offset) => outerX + towardRoom * offset;
  const lying = isWest ? Math.PI / 2 : -Math.PI / 2;

  // Yatak 1 (kuzeybatı): baş ucu kapıdan uzak kısa duvarda, 1.9 m boyunca Z'ye
  // paralel uzanır. Kişisel eşyalar yatağın ve masanın üstüne oturur.
  const bedX = pos(1.3);
  const bedZ = inner.minZ + 0.49;
  layout.add(floor, room, 'pillow', {
    x: bedX + towardRoom * 0.62, z: bedZ, w: 0.5, d: 0.32, h: 0.12,
    lift: 0.56, rotY: 0, solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'blanket', {
    x: bedX - towardRoom * 0.12, z: bedZ, w: 0.9, d: 0.86, h: 0.14,
    lift: 0.575, rotY: 0, solid: false, allowOverlap: true
  });

  // Masa: girişte solda (güney duvarı, kapı yayı dışında).
  const deskX = (isWest ? inner.maxX : inner.minX) - (isWest ? 0.85 : -0.85);
  const deskZ = inner.maxZ - 0.31;
  layout.add(floor, room, 'books', {
    x: deskX - towardRoom * 0.12, z: deskZ - 0.1, w: 0.24, d: 0.17,
    lift: 0.79, solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'notebook', {
    x: deskX + towardRoom * 0.04, z: deskZ + 0.1, w: 0.21, d: 0.26,
    lift: 0.79, solid: false, allowOverlap: true
  });
  // Masa lambası: oyuncunun odasındaki kişisel eşya (dekoratif).
  layout.add(floor, room, 'deskLamp', {
    x: deskX + towardRoom * 0.42, z: deskZ - 0.18, w: 0.16, d: 0.16, h: 0.34,
    lift: 0.79, solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'charger', {
    x: deskX + towardRoom * 0.3, z: deskZ - 0.08, w: 0.1, d: 0.16,
    lift: 0.79, solid: false, allowOverlap: true
  });
  void lying;
}

function layoutDining(layout, floor, room) {
  // YEMEKHANE (kullanıcı görevi 10): salon DİKEY ve uzun. Girişten içeri
  // girildiğinde SOLDA (batı) kesintisiz servis tezgâhları, SAĞDA (doğu) düzenli
  // masa sıraları ve masaya dönük sandalyeler; aralarında 2 m'lik geçiş şeridi.
  const { inner } = layout.orient(floor, room);
  const door = layout.roomContext(floor, room).doors?.find((d) => d.type === 'double');
  const doorZ = door?.center.z ?? 8.46;

  // --- SOL: servis tezgâhları (kapı önü boş bırakılır) ---
  const counterX = inner.minX + 0.42;
  const segments = [
    [inner.minZ + 0.6, inner.minZ + 5.6],
    [inner.minZ + 6.0, inner.minZ + 9.6],
    [doorZ + 1.5, inner.maxZ - 0.6]
  ];
  for (const [z1, z2] of segments) {
    const len = z2 - z1;
    if (len < 1.2) continue;
    if (z1 < doorZ + 1.0 && z2 > doorZ - 1.0 && z1 < doorZ) {
      // Kapı yayına denk gelen dilim kısaltılır.
      if (z1 < doorZ - 1.0) {
        const trimmed = doorZ - 1.0 - z1;
        if (trimmed >= 1.2) {
          layout.add(floor, room, 'counter', {
            x: counterX, z: z1 + trimmed / 2, w: 0.8, d: trimmed, h: 0.95, rotY: 0
          });
        }
      }
      continue;
    }
    layout.add(floor, room, 'counter', {
      x: counterX, z: z1 + len / 2, w: 0.8, d: len, h: 0.95, rotY: 0
    });
  }
  // Tepsi kızağı tezgâhın oyuncu tarafında, ilk dilimin yanında.
  layout.add(floor, room, 'trayRail', {
    x: counterX + 0.95, z: inner.minZ + 3.0, w: 0.45, d: 2.4, h: 0.9,
    rotY: 0, solid: false
  });

  // --- SAĞ: masa sıraları (tek kolon, aralarında geçiş) ---
  const tableX = inner.minX + 4.25;
  const tableW = 1.7;
  const tableD = 0.95;
  // Sekiz sıra: eşit aralıkla (aralarda geçiş şeridi kalır).
  const rowStart = inner.minZ + 2.2;
  const rowEnd = inner.maxZ - 1.7;
  const rowStep = (rowEnd - rowStart) / 7;
  const rows = [];
  for (let i = 0; i < 8; i += 1) rows.push(rowStart + rowStep * i);

  for (const z of rows) {
    layout.add(floor, room, 'table', { x: tableX, z, w: tableW, d: tableD, h: 0.78 });
    // Sofra donanımı: iki kişilik takım masanın üstünde (dekoratif).
    for (const dx of [-0.36, 0.36]) {
      layout.add(floor, room, 'tableware', {
        x: tableX + dx, z, w: 0.62, d: 0.34, h: 0.12,
        lift: 0.78, solid: false, allowOverlap: true
      });
    }
    // Masaya DÖNÜK sandalyeler: iki yan + iki baş = 6 sandalye/masa.
    for (const dx of [-(tableW / 2 + 0.32), tableW / 2 + 0.32]) {
      layout.add(floor, room, 'chair', {
        x: tableX + dx, z, w: 0.5, d: 0.5, h: 0.95,
        rotY: dx < 0 ? Math.PI / 2 : -Math.PI / 2
      });
    }
    for (const dz of [-0.72, 0.72]) {
      for (const dx of [-0.42, 0.42]) {
        layout.add(floor, room, 'chair', {
          x: tableX + dx, z: z + dz, w: 0.5, d: 0.5, h: 0.95,
          rotY: dz < 0 ? Math.PI : 0
        });
      }
    }
  }

  // Sebil (satış otomatı değil) tezgâhların ucunda; çöp ve söndürücü duvarda.
  layout.add(floor, room, 'waterDispenser', {
    x: counterX + 1.05, z: doorZ + 1.9, w: 0.4, d: 0.4, h: 1.05, rotY: Math.PI / 2
  });
  layout.add(floor, room, 'bin', { x: counterX + 1.05, z: inner.maxZ - 1.0, w: 0.34, d: 0.34, h: 0.62 });
  layout.add(floor, room, 'noticeboard', {
    x: inner.minX + 0.04, z: inner.minZ + 1.6, w: 1.6, d: 0.05, h: 1.0,
    rotY: Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'extinguisher', {
    x: inner.minX + 0.08, z: inner.minZ + 0.45, w: 0.3, d: 0.25, h: 0.78,
    rotY: Math.PI / 2, solid: false, mount: true
  });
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

  // PERSONEL ODASI (kullanıcı görevi 9): üç öğrenci masası kaldırıldı; tek
  // personel masası + alet/ekipman dolabı + tezgâh. Havada duran pano yok.
  const staffDeskX = inner.minX + 0.42;
  layout.add(floor, room, 'desk', {
    x: staffDeskX, z: cz - 0.35, w: 1.8, d: 0.85, h: 0.78, rotY: Math.PI / 2
  });
  layout.add(floor, room, 'chair', {
    x: staffDeskX + 0.8, z: cz - 0.35, w: 0.5, d: 0.5, h: 0.98, rotY: Math.PI / 2
  });
  // Alet dolabı: kuzey duvarında, kapı yayının dışında.
  layout.add(floor, room, 'locker', {
    x: (inner.minX + inner.maxX) / 2 - 0.4, z: inner.minZ + 0.26, w: 1.8, d: 0.48, h: 1.85, rotY: 0
  });
  // Ekipman tezgâhı: güney duvarında (kapı yayının güneyinde), aletler burada.
  layout.add(floor, room, 'counter', {
    x: inner.maxX - 2.35, z: inner.maxZ - 0.36, w: 1.8, d: 0.66, h: 0.9, rotY: Math.PI
  });
  // Askılık: kuzeybatı köşesinde; kapı geçişini kapatmaz.
  layout.add(floor, room, 'coatRack', {
    x: inner.minX + 0.4, z: inner.minZ + 0.35, w: 0.44, d: 0.44, h: 1.75
  });
  layout.add(floor, room, 'bin', { x: inner.maxX - 0.5, z: inner.minZ + 0.4, w: 0.34, d: 0.34, h: 0.62 });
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
/**
 * GİRİŞ KATI ISLAK HACİM (kullanıcı görevi 8)
 *
 * Kullanıcı düzeltmesi: "lavabo ve tuvalet aynı alanda; ayrı lavabo odası
 * kaldırılacak." Tek kapının arkasında üç bölge var:
 *   kuzey → tuvalet kabinleri, orta → lavabo/ayna sırası, güney → bulaşık ve
 *   temizlik alanı (yemekhane öncesi el yıkama buraya taşındı).
 */
function layoutGroundWet(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const midX = (inner.minX + inner.maxX) / 2;

  // 1) Tuvalet kabinleri: kuzey duvarı boyunca dört kabin (tek kapı arkasında).
  for (const x of [inner.minX + 1.05, inner.minX + 2.45, inner.minX + 3.85, inner.minX + 5.25]) {
    layout.add(floor, room, 'stall', { x, z: inner.minZ + 0.78, w: 1.25, d: 1.5, h: 2.05, rotY: 0 });
    layout.add(floor, room, 'squatToilet', {
      x, z: inner.minZ + 0.62, w: 0.6, d: 0.66, h: 0.26, rotY: Math.PI, allowOverlap: true
    });
  }

  // 2) Lavabo sırası: batı duvarında dört lavabo + ayna (kapı yayının kuzey ve
  //    güneyinde). Kapı yayı boş kalır (z −1.5…−0.3).
  for (const z of [-3.1, -2.35, 0.75, 1.5]) {
    layout.add(floor, room, 'sink', {
      x: inner.minX + 0.28, z, w: 0.62, d: 0.44, h: 1.05, rotY: Math.PI / 2
    });
    layout.add(floor, room, 'mirror', {
      x: inner.minX + 0.02, z, w: 0.55, d: 0.04, h: 0.8, rotY: Math.PI / 2, solid: false, mount: true
    });
  }
  layout.add(floor, room, 'paperTowel', {
    x: inner.maxX - 0.06, z: -2.0, w: 0.3, d: 0.2, h: 1.3,
    rotY: -Math.PI / 2, solid: false, mount: true
  });
  layout.add(floor, room, 'bin', { x: inner.maxX - 0.55, z: -3.3, w: 0.34, d: 0.34, h: 0.62 });

  // 3) Bulaşık / temizlik bölgesi: güney uçta tezgâh, musluk ve paspas lavabosu.
  layout.add(floor, room, 'counter', {
    x: midX + 0.35, z: inner.maxZ - 0.4, w: 2.6, d: 0.72, h: 0.95, rotY: 0
  });
  layout.add(floor, room, 'sink', {
    x: midX + 1.0, z: inner.maxZ - 0.4, w: 0.62, d: 0.44, h: 1.05, lift: 0.95, rotY: 0,
    solid: false, allowOverlap: true
  });
  layout.add(floor, room, 'mopSink', {
    x: inner.minX + 0.45, z: inner.maxZ - 0.55, w: 0.6, d: 0.5, h: 0.75, rotY: Math.PI / 2
  });
  layout.add(floor, room, 'bin', { x: inner.maxX - 0.55, z: inner.maxZ - 0.6, w: 0.34, d: 0.34, h: 0.62 });
}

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
 * ORTAK ISLAK HACİM BLOĞU — r25 (kullanıcı kuralı, üç blok AYNI düzen)
 *
 * Her ıslak hacim bloğunda (1. kat A/B/C ve 2. kat) program birebir aynıdır:
 *   • KUZEY duvarında 3 duş kabini (cam kapıları geçiş şeridine bakar),
 *   • GÜNEY duvarında 3 kabin içinde 3 ALATURKA tuvalet (klozet YOK),
 *   • DIŞ CEPHE duvarında 3 lavabo + 3 ayna (batı cephesi),
 *   • ortada kesintisiz geçiş şeridi; kapı doğrudan bu şeride açılır.
 *
 * Ölçüler odanın kendi iç sınırlarından ve kapı merkezinden türetilir; bu yüzden
 * aynı kod koridorun sağındaki (batı) ve solundaki (doğu) bloklarda aynı sonucu
 * verir — aynalama `f()` (dış duvardan) ve `d()` (kapı duvarından) ile yapılır.
 * Yeni ölçüler `WET_PROGRAM` sabitindedir; sayımlar testle doğrulanır.
 */
export const WET_PROGRAM = Object.freeze({
  showers: 3,
  squatToilets: 3,
  sinks: 3,
  showerSize: 0.95,
  showerPitch: 0.98,
  stallWidth: 0.92,
  stallDepth: 1.25,
  stallHeight: 2.05,
  panWidth: 0.6,
  panDepth: 0.66,
  sinkZone: 0.46,
  sinkPitch: 0.66,
  // Dış duvardaki lavaboların önünde bırakılan serbest şerit (m).
  sinkStanding: 1.1
});

function layoutWetBlock(layout, floor, room) {
  const { inner, isWest } = layout.orient(floor, room);
  const P = WET_PROGRAM;
  // `f()` dış cephe duvarından, `d()` kapı duvarından uzaklık (aynalı).
  const inward = isWest ? 1 : -1;
  const doorWallX = isWest ? inner.maxX : inner.minX;
  const outerWallX = isWest ? inner.minX : inner.maxX;
  const f = (offset) => outerWallX + inward * offset;
  const d = (offset) => doorWallX - inward * offset;
  const minZ = inner.minZ;
  const maxZ = inner.maxZ;

  // Kapı merkezi: geçiş şeridi kapıya hizalanır (kapı duvarı boyunca z).
  const door = layout.plan.doors.find((entry) => entry.id === `d-${room.id}` && entry.floorId === floor.id);
  const aisleZ = door ? door.center.z : (minZ + maxZ) / 2;

  // --- 1) Duş kabinleri: KUZEY duvarı (geçiş şeridine bakar) ----------------
  const showerZ = minZ + P.showerSize / 2 + 0.02;
  const fixtureStart = P.sinkZone + P.sinkStanding; // lavabo şeridinden sonra
  for (let i = 0; i < P.showers; i += 1) {
    layout.add(floor, room, 'shower', {
      x: f(fixtureStart + P.showerSize / 2 + P.showerPitch * i),
      z: showerZ,
      w: P.showerSize,
      d: P.showerSize,
      h: 2.2,
      // Cam kapı (+X) geçiş şeridine (+Z güney) bakar.
      rotY: -Math.PI / 2
    });
  }

  // --- 2) Alaturka tuvalet kabinleri: GÜNEY duvarı --------------------------
  const stallZ = maxZ - P.stallDepth / 2 - 0.02;
  for (let i = 0; i < P.squatToilets; i += 1) {
    const x = f(fixtureStart + P.stallWidth / 2 + P.showerPitch * i);
    layout.add(floor, room, 'stall', {
      x, z: stallZ, w: P.stallWidth, d: P.stallDepth, h: P.stallHeight,
      // Kabin kapısı kuzeye (geçiş şeridine) bakar.
      rotY: Math.PI
    });
    layout.add(floor, room, 'squatToilet', {
      x, z: stallZ + P.panDepth * 0.16, w: P.panWidth, d: P.panDepth, h: 0.26,
      rotY: Math.PI, allowOverlap: true
    });
  }

  // --- 3) Lavabo sırası: DIŞ CEPHE duvarı (batı) ----------------------------
  const sinkRot = isWest ? Math.PI / 2 : -Math.PI / 2;
  for (let i = 0; i < P.sinks; i += 1) {
    const z = aisleZ + P.sinkPitch * (i - (P.sinks - 1) / 2);
    layout.add(floor, room, 'sink', {
      x: f(P.sinkZone / 2 + 0.02), z, w: 0.62, d: P.sinkZone - 0.02, h: 1.05, rotY: sinkRot
    });
    layout.add(floor, room, 'mirror', {
      x: f(0.035), z, w: 0.55, d: 0.04, h: 0.8, rotY: sinkRot, solid: false, mount: true
    });
  }

  // --- 4) Servis: kağıt havlu (dış duvarda) ve çöp (kapı duvarı yanında) -----
  layout.add(floor, room, 'paperTowel', {
    x: f(0.05),
    z: aisleZ + P.sinkPitch * (P.sinks / 2) + 0.35,
    w: 0.3, d: 0.2, h: 1.3,
    rotY: sinkRot, solid: false, mount: true
  });
  // Çöp: lavabo önü geçişinin kuzey köşesinde (kapı yayının ve armatürlerin
  // dışında, duş sırasının batısında kalan serbest cepte).
  layout.add(floor, room, 'bin', {
    x: f(P.sinkZone + 0.59), z: minZ + 0.34, w: 0.34, d: 0.34, h: 0.62
  });

  void inward;
}

/**
 * TUVALET HOLÜ — r27 (kullanıcı kuralı + referans plan).
 *
 * Katın güney ucundaki TAM GENİŞLİKTE ıslak hacim bloğu: koridorun bittiği
 * duvardaki ortalanmış kapıdan girilir. Program öteki bloklarla aynıdır
 * (3 duş + 3 alaturka kabin + 3 lavabo); fark, kapının kuzey duvarında ve
 * eksende olması, mekânın 14.8 m genişliğinde bir HOL gibi çalışmasıdır.
 *
 * Yerleşim:
 *   • kuzey duvarının BATI kanadı: 3 duş kabini (kapı ortada, kanatlar açık),
 *   • güney duvarının BATI kanadı: 3 alaturka kabin (3 tekne),
 *   • doğu duvarı: 3 lavabo + 3 ayna (koridordan en uzak duvar),
 *   • ortada kapıdan lavabolara kadar kesintisiz geçiş alanı.
 */
function layoutWetHall(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const P = WET_PROGRAM;
  const minZ = inner.minZ;
  const maxZ = inner.maxZ;
  const centerZ = (minZ + maxZ) / 2;
  const westStart = inner.minX + 0.9;

  // --- 1) Duş kabinleri: KUZEY duvarı, batı kanadı -----------------------
  const showerZ = minZ + P.showerSize / 2 + 0.02;
  for (let i = 0; i < P.showers; i += 1) {
    layout.add(floor, room, 'shower', {
      x: westStart + i * P.showerPitch,
      z: showerZ,
      w: P.showerSize,
      d: P.showerSize,
      h: 2.2,
      rotY: -Math.PI / 2
    });
  }

  // --- 2) Alaturka tuvalet kabinleri: GÜNEY duvarı, batı kanadı ----------
  const stallZ = maxZ - P.stallDepth / 2 - 0.02;
  for (let i = 0; i < P.squatToilets; i += 1) {
    const x = westStart + i * P.showerPitch;
    layout.add(floor, room, 'stall', {
      x, z: stallZ, w: P.stallWidth, d: P.stallDepth, h: P.stallHeight,
      rotY: Math.PI
    });
    layout.add(floor, room, 'squatToilet', {
      x, z: stallZ + P.panDepth * 0.16, w: P.panWidth, d: P.panDepth, h: 0.26,
      rotY: Math.PI, allowOverlap: true
    });
  }

  // --- 3) Lavabo sırası: DOĞU duvarı (kapıdan en uzak duvar) -------------
  const sinkRot = -Math.PI / 2; // lavabo doğu duvarında, batıya (içeri) bakar
  for (let i = 0; i < P.sinks; i += 1) {
    const z = centerZ + P.sinkPitch * (i - (P.sinks - 1) / 2);
    layout.add(floor, room, 'sink', {
      x: inner.maxX - P.sinkZone / 2 - 0.02, z, w: 0.62, d: P.sinkZone - 0.02, h: 1.05, rotY: sinkRot
    });
    layout.add(floor, room, 'mirror', {
      x: inner.maxX - 0.035, z, w: 0.55, d: 0.04, h: 0.8, rotY: sinkRot, solid: false, mount: true
    });
  }

  // --- 4) Servis: kağıt havlu (doğu duvarı) ve çöp (güneydoğu köşesi) -----
  layout.add(floor, room, 'paperTowel', {
    x: inner.maxX - 0.05,
    z: centerZ + P.sinkPitch * (P.sinks / 2) + 0.35,
    w: 0.3, d: 0.2, h: 1.3,
    rotY: sinkRot, solid: false, mount: true
  });
  layout.add(floor, room, 'bin', {
    x: inner.maxX - 0.45, z: maxZ - 0.3, w: 0.34, d: 0.34, h: 0.62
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
  // r23: 1. kattaki salon kalktığı için bu salon tek etüt alanı; masa sayısı
  // 16 kişilik programı karşılayacak yoğunluğa çıkarıldı (adım 1.25 m).
  const deskW = 0.95;
  const deskD = 0.6;
  const step = 1.15;
  const cornerGap = 1.2;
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
  // Kitaplıklar KORİDORDAN UZAK duvarın iki ucunda (kapı yayı dışında).
  const farWallX = isWest ? inner.minX : inner.maxX;
  const shelfRot = isWest ? Math.PI / 2 : -Math.PI / 2;
  for (const z of []) {
    layout.add(floor, room, 'bookshelf', {
      x: farWallX + (isWest ? 0.24 : -0.24), z, w: 1.3, d: 0.34, h: 1.9, rotY: shelfRot
    });
  }
  layout.add(floor, room, 'noticeboard', {
    x: farWallX + (isWest ? 0.04 : -0.04), z: inner.minZ + Math.min(2.1, depth * 0.4), w: 1.2, d: 0.05, h: 0.85,
    rotY: shelfRot, solid: false, mount: true
  });
  layout.add(floor, room, 'wallClock', {
    x: farWallX + (isWest ? 0.04 : -0.04), z: inner.maxZ - Math.min(1.6, depth * 0.2), w: 0.36, d: 0.06, h: 0.36,
    rotY: shelfRot, solid: false, mount: true
  });
  layout.add(floor, room, 'bin', {
    x: farWallX + (isWest ? 0.5 : -0.5), z: inner.minZ + 0.35, w: 0.34, d: 0.34, h: 0.62
  });
  // Sebil: koridordan uzak duvarın köşesinde, masa halkasının dışında.
  layout.add(floor, room, 'waterDispenser', {
    x: farWallX + (isWest ? 0.3 : -0.3), z: inner.maxZ - 0.35, w: 0.4, d: 0.4, h: 1.05,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2
  });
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
  // MASA TENİSİ ODASI — r25 (kullanıcı kuralı)
  //
  // Kullanıcı düzeltmesi: bu odada **yalnızca bir masa tenisi masası** olacak.
  // Çamaşır makinesi, kurutmalık, katlama tezgâhı, paspas lavabosu, bank, çöp,
  // raketlik ve top sepeti kaldırıldı; oda artık gerçek bir oyun salonu.
  // Masa, oda sınırlarından hesaplanır (mutlak koordinat yok) ve kapı yayının
  // dışında kalır; çevresinde 1.6 m'lik oyun alanı bırakılır.
  const { inner } = layout.orient(floor, room);
  const midX = (inner.minX + inner.maxX) / 2;
  const midZ = (inner.minZ + inner.maxZ) / 2;
  // Masa, 1.5 m'lik çift kapının yayını kapatmasın diye merkezden 0.45 m
  // dış cepheye kaydırılır; iki kısa uçta oyun payı kalır.
  layout.add(floor, room, 'tableTennis', {
    x: midX - (room.bounds.maxX <= 0 ? 0.45 : -0.45), z: midZ, w: 2.74, d: 1.52, h: 0.76, rotY: 0
  });
}

function layoutPrayer(layout, floor, room) {
  const { inner, isWest } = layout.orient(floor, room);
  const farWallX = isWest ? inner.minX : inner.maxX;
  const doorWallX = isWest ? inner.maxX : inner.minX;
  const towardRoom = isWest ? 1 : -1;
  const width = inner.maxZ - inner.minZ;

  // Yeşil halı: iç alanın tamamı (kenarlarda 0.12 m pay).
  layout.add(floor, room, 'rug', {
    x: (inner.minX + inner.maxX) / 2,
    z: (inner.minZ + inner.maxZ) / 2,
    w: inner.maxX - inner.minX - 0.24,
    d: width - 0.24,
    h: 0.02,
    rotY: 0,
    solid: false,
    allowOverlap: true,
    color: 'prayerGreen'
  });

  // Kitaplık: uzak (dış) duvarda, kapıdan uzak köşede.
  layout.add(floor, room, 'bookshelf', {
    x: farWallX + towardRoom * 0.22,
    z: inner.maxZ - 0.85,
    w: 1.4,
    d: 0.34,
    h: 1.9,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2
  });

  // Ayakkabılık: kapı yanında (kapı yayının dışında).
  layout.add(floor, room, 'locker', {
    x: doorWallX - towardRoom * 0.28,
    z: inner.minZ + 0.35,
    w: 0.7,
    d: 0.45,
    h: 1.1,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2
  });

  // Kıble/bilgi panosu ve saat: uzak duvarda, göz hizasında.
  layout.add(floor, room, 'noticeboard', {
    x: farWallX + towardRoom * 0.04,
    z: inner.minZ + Math.min(1.6, width * 0.4),
    w: 0.9,
    d: 0.05,
    h: 0.7,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2,
    solid: false,
    mount: true
  });
  layout.add(floor, room, 'wallClock', {
    x: farWallX + towardRoom * 0.04,
    z: inner.minZ + 0.4,
    w: 0.34,
    d: 0.06,
    h: 0.34,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2,
    solid: false,
    mount: true
  });
}

function layoutTeacherRoom(layout, floor, room) {
  // r27 — REFERANS PLAN: dış duvarda masa (monitör/evrak) + sandalye, yan
  // duvarlarda dolap/raf dizisi. Planda yatak çizilmemiştir; ancak nöbetçi
  // öğretmenin (Bülent Kaya) gece durağı bu odadır, bu yüzden yatak duvar
  // dibine alınmış küçük bir karyola olarak KORUNUR (NPC programı buna bağlı).
  const { inner, isWest } = layout.orient(floor, room);
  const outerX = isWest ? inner.minX : inner.maxX;
  const towardRoom = isWest ? 1 : -1;
  const pos = (offset) => outerX + towardRoom * offset;
  const cz = (inner.minZ + inner.maxZ) / 2;
  const faceDesk = isWest ? -Math.PI / 2 : Math.PI / 2;

  // 1) Masa: dış duvara yaslı, odanın ortasında; uzun kenarı duvar boyunca.
  layout.add(floor, room, 'desk', {
    x: pos(0.34), z: cz, w: 1.5, d: 0.66, h: 0.78, rotY: Math.PI / 2
  });
  layout.add(floor, room, 'chair', {
    x: pos(1.05), z: cz, w: 0.5, d: 0.5, h: 0.95, rotY: faceDesk
  });

  // 2) Karyola: kuzey duvarı boyunca, kapı yayının dışında.
  layout.add(floor, room, 'bed', {
    x: pos(2.2), z: inner.minZ + 0.45, w: 1.9, d: 0.9, h: 0.55, rotY: 0
  });
  layout.add(floor, room, 'nightstand', {
    x: pos(3.62), z: inner.minZ + 0.45, w: 0.42, d: 0.42, h: 0.55
  });

  // 3) Dolap ve raf: güney duvarı + kapı yanı.
  layout.add(floor, room, 'wardrobe', {
    x: pos(3.3), z: inner.maxZ - 0.3, w: 0.95, d: 0.55, h: 2.0, rotY: 0
  });
  layout.add(floor, room, 'bookshelf', {
    x: pos(4.6), z: inner.minZ + 0.22, w: 1.2, d: 0.34, h: 1.9, rotY: 0
  });
  layout.add(floor, room, 'wallClock', {
    x: pos(0.04), z: inner.minZ + 1.2, w: 0.34, d: 0.06, h: 0.34,
    rotY: isWest ? Math.PI / 2 : -Math.PI / 2, solid: false, mount: true
  });
}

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

    // Kullanıcı kuralı: koridorda oturma bankı ve saksı YOK.

    layout.add(floor, room, 'noticeboard', {
      x: inner.maxX - 0.04, z: inner.maxZ - 2.3, w: 1.5, d: 0.05, h: 0.9,
      rotY: -Math.PI / 2, solid: false, mount: true
    });
    layout.add(floor, room, 'extinguisher', {
      x: inner.minX + 0.06, z: 9.6, w: 0.3, d: 0.25, h: 0.8,
      rotY: Math.PI / 2, solid: false, mount: true
    });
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
    planted += 1;
  }
}

function layoutHall(layout, floor, room) {
  const { inner } = layout.orient(floor, room);
  const cx = (inner.minX + inner.maxX) / 2;

  // Kullanıcı kuralı: holde oturma bankı YOK.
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
      // r20/r23 — 107 "Boş Oda": eşya yok (kullanıcı kuralı + referans plan).
      if (room.id === 'l1-room-107' || room.id === 'l2-room-107') continue;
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
          // Görev 8: tuvalet + lavabo + bulaşık alanı TEK odada, tek kapı arkasında.
          layoutGroundWet(layout, floor, room);
          break;
        case 'l1-wet-a':
        case 'l1-wet-b':
        case 'l2-wet':
          // r25 kullanıcı kuralı: üç blok da AYNI program (3 duş + 3 alaturka
          // tuvalet + 3 lavabo, ortada geçiş şeridi, klozet yok).
          layoutWetBlock(layout, floor, room);
          break;
        case 'l1-wet-c':
          // r27: katın güney ucundaki TAM GENİŞLİKTE blok. Kapı kuzey duvarında
          // ve eksende olduğu için yan blok yerleşimi (dış cephe duvarı) uymaz.
          layoutWetHall(layout, floor, room);
          break;
        case 'l2-study':
          layoutStudy(layout, floor, room);
          break;
        case 'l1-mescit':
          layoutPrayer(layout, floor, room);
          break;
        case 'l1-tennis':
        case 'l2-tennis':
          layoutTennis(layout, floor, room);
          break;
        // KULLANICI KURALI (r20): merdiven sahanlığında mobilya YOK.
        // (Eski `layoutStairHead` ayakkabı dolabını kaldırıyordu — silindi.)
        case 'l1-stair-head':
        case 'l2-stair-head':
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
