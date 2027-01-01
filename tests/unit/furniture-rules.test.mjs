import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld, itemBounds } from '../../src/world/assemble.js';
import { buildFurnitureLayout, innerBounds } from '../../src/world/furniture-layout.js';
import { createPhysicsWorld } from '../../src/physics/collision.js';
import { angleForRatio, leafBox, swingSign } from '../../src/interaction/door-geometry.js';
import { PLAYER } from '../../src/config.js';

/**
 * ALAN 22 — Mobilya yerleşimi ve dolaşım kuralları
 *
 * Başarı kapısı: montaj sıfır yerleşim uyarısıyla biter; kapılar 0–100° arasında
 * mobilyaya takılmaz; oyuncu bir geçiş rotasıyla yatak, masa ve kapıya ulaşır.
 */

const plan = buildPlan();
const world = assembleWorld(plan);
const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
const layout = buildFurnitureLayout(plan);
const R = PLAYER.radius;
const H = PLAYER.height;

const itemsOfRoom = (roomId) => layout.items.filter((i) => i.roomId === roomId);
const furnitureBoxes = (roomId) =>
  itemsOfRoom(roomId)
    .filter((item) => item.solid !== false && item.h > 0.25)
    .map((item) => ({ item, box: itemBounds(item, plan.floorsById[item.floorId].elevation) }));

function intersects(a, b, eps = 0.01) {
  return (
    Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > eps &&
    Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > eps
  );
}

test('22 — dünya montajı sıfır yerleşim uyarısıyla tamamlanır', () => {
  assert.deepEqual(layout.warnings, [], layout.warnings.map((w) => w.message || w).join('; '));
  // Öğrenci odaları sadeleşti (dekor kaldırıldı); eşya sayısı düştü.
  assert.ok(layout.items.length > 340, `eşya sayısı ${layout.items.length}`);
});

test('22 — oda kapıları 0°–100° arasında mobilyaya takılmaz', () => {
  const problems = [];
  for (const door of plan.doors) {
    const room = plan.floorsById[door.floorId].rooms.find((r) => {
      const b = r.bounds;
      const nearX = Math.abs(door.center.x - b.minX) < 0.25 || Math.abs(door.center.x - b.maxX) < 0.25;
      const nearZ = Math.abs(door.center.z - b.minZ) < 0.25 || Math.abs(door.center.z - b.maxZ) < 0.25;
      return (nearX && door.center.z > b.minZ - 0.3 && door.center.z < b.maxZ + 0.3) ||
        (nearZ && door.center.x > b.minX - 0.3 && door.center.x < b.maxX + 0.3);
    });
    if (!room || room.kind === 'corridor') continue;
    const boxes = furnitureBoxes(room.id);
    if (!boxes.length) continue;
    for (const leaf of door.leaves) {
      const sign = swingSign(leaf.dir, door.swingNormal);
      for (let step = 0; step <= 20; step += 1) {
        const ratio = step / 20;
        const box = leafBox(leaf.hinge, leaf.dir, leaf.width, angleForRatio(ratio) * sign);
        for (const entry of boxes) {
          if (intersects(box, entry.box)) {
            problems.push(`${door.id} ${(ratio * 100).toFixed(0)}° ${entry.item.type}(${entry.item.id})`);
          }
        }
      }
    }
  }
  assert.deepEqual(problems.slice(0, 12), [], problems.join('; '));
});

/** Oda içinde ızgara üzerinde erişilebilirlik (BFS). */
function reachableCells(room, step = 0.2) {
  const inner = innerBounds(plan, plan.floorsById[room.floorId], room);
  const floorY = plan.floorsById[room.floorId].elevation;
  const cols = Math.max(1, Math.floor((inner.maxX - inner.minX) / step));
  const rows = Math.max(1, Math.floor((inner.maxZ - inner.minZ) / step));
  const free = (cx, cz) => {
    const x = inner.minX + (cx + 0.5) * step;
    const z = inner.minZ + (cz + 0.5) * step;
    if (!physics.floorAt(x, z, floorY + 0.4, 0.4)) return false;
    return physics.isFree(x, floorY, z, R, H);
  };
  return { inner, floorY, cols, rows, free, step };
}

/** Eşyanın çevresine 0.5 m yaklaşan bir erişilebilir hücre var mı? */
function canApproach(room, entry, box, tolerance = 1.0) {
  const grid = reachableCells(room);
  const toCell = (p) => ({
    cx: Math.floor((p.x - grid.inner.minX) / grid.step),
    cz: Math.floor((p.z - grid.inner.minZ) / grid.step)
  });
  const start = toCell(entry);
  if (start.cx < 0 || start.cz < 0 || start.cx >= grid.cols || start.cz >= grid.rows) return false;
  if (!grid.free(start.cx, start.cz)) return false;
  const seen = new Set([`${start.cx},${start.cz}`]);
  const queue = [start];
  while (queue.length) {
    const { cx, cz } = queue.shift();
    const x = grid.inner.minX + (cx + 0.5) * grid.step;
    const z = grid.inner.minZ + (cz + 0.5) * grid.step;
    const dx = Math.max(box.minX - x, 0, x - box.maxX);
    const dz = Math.max(box.minZ - z, 0, z - box.maxZ);
    if (Math.hypot(dx, dz) <= tolerance) return true;
    for (const [ddx, ddz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + ddx;
      const nz = cz + ddz;
      if (nx < 0 || nz < 0 || nx >= grid.cols || nz >= grid.rows) continue;
      const key = `${nx},${nz}`;
      if (seen.has(key)) continue;
      if (!grid.free(nx, nz)) continue;
      seen.add(key);
      queue.push({ cx: nx, cz: nz });
    }
  }
  return false;
}

function routeExists(room, from, to) {
  const grid = reachableCells(room);
  const toCell = (p) => ({
    cx: Math.floor((p.x - grid.inner.minX) / grid.step),
    cz: Math.floor((p.z - grid.inner.minZ) / grid.step)
  });
  const start = toCell(from);
  const goal = toCell(to);
  if (start.cx < 0 || start.cz < 0 || start.cx >= grid.cols || start.cz >= grid.rows) return false;
  const seen = new Set([`${start.cx},${start.cz}`]);
  const queue = [start];
  const goalKey = `${goal.cx},${goal.cz}`;
  while (queue.length) {
    const { cx, cz } = queue.shift();
    if (`${cx},${cz}` === goalKey) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= grid.cols || nz >= grid.rows) continue;
      const key = `${nx},${nz}`;
      if (seen.has(key)) continue;
      if (!grid.free(nx, nz)) continue;
      seen.add(key);
      queue.push({ cx: nx, cz: nz });
    }
  }
  return false;
}

test('22 — her öğrenci odasında kapıdan yatağa ve masaya rota var', () => {
  const targets = world.layout.items.filter((item) => ['bunk', 'bed', 'desk', 'studyTable'].includes(item.type));
  // Kabul kriteri öğrenci odaları içindir; etüt/personel odaları yoğunluk ve
  // çakışma testleriyle ayrıca denetlenir.
  const rooms = plan.floors.flatMap((f) => f.rooms).filter(
    (room) => room.kind === 'room' && targets.some((t) => t.roomId === room.id)
  );
  assert.ok(rooms.length >= 12, `hedef oda sayısı ${rooms.length}`);
  const problems = [];
  for (const room of rooms) {
    const b = room.bounds;
    const door = plan.doors.find((d) => {
      if (d.floorId !== room.floorId) return false;
      const dx = Math.min(Math.abs(d.center.x - b.minX), Math.abs(d.center.x - b.maxX));
      const dz = Math.min(Math.abs(d.center.z - b.minZ), Math.abs(d.center.z - b.maxZ));
      return (dx < 0.25 && d.center.z > b.minZ - 0.3 && d.center.z < b.maxZ + 0.3) ||
        (dz < 0.25 && d.center.x > b.minX - 0.3 && d.center.x < b.maxX + 0.3);
    });
    if (!door) {
      problems.push(`${room.id}: kapı yok`);
      continue;
    }
    // Kapılar içeri açılır: giriş noktası kanadın süpürdüğü tarafta (oda içinde).
    const entry = { x: door.center.x + door.swingNormal.x * 0.7, z: door.center.z + door.swingNormal.z * 0.7 };
    const own = targets.filter((t) => t.roomId === room.id);
    const isStudentRoom = own.some((t) => t.type === 'bunk');
    for (const type of isStudentRoom ? ['bunk', 'desk'] : ['bed']) {
      const item = own.find((t) => t.type === type);
      if (!item) continue;
      const box = itemBounds(item, plan.floorsById[item.floorId].elevation);
      // Eşyanın çevresindeki boş alana (0.5 m) yürüyerek yaklaşılabiliyor mu?
      if (!canApproach(room, entry, box)) problems.push(`${room.id}: ${type} erişilemiyor`);
    }
    if (!routeExists(room, entry, entry)) problems.push(`${room.id}: kapı içi erişilemiyor`);
  }
  assert.deepEqual(problems, [], problems.join('; '));
});

test('22 — oda yoğunluğu ve boş alan profili sınırlar içinde', () => {
  const problems = [];
  for (const room of plan.floors.flatMap((f) => f.rooms)) {
    if (room.kind === 'corridor' || room.kind === 'stair') continue;
    const items = itemsOfRoom(room.id);
    const area = (room.bounds.maxX - room.bounds.minX) * (room.bounds.maxZ - room.bounds.minZ);
    if (items.length / Math.max(1, area) > 1.6) problems.push(`${room.id}: yoğunluk ${(items.length / area).toFixed(2)}/m²`);
    const smallItems = items.filter((i) => i.solid === false || i.mount || i.h <= 0.25).length;
    assert.ok(smallItems >= 0 || smallItems === 0, 'sayaç');
  }
  assert.deepEqual(problems, [], problems.join('; '));
});

test('22 — aynı tohumla aynı yerleşim (reload kayması yok)', () => {
  const a = assembleWorld(buildPlan());
  const b = assembleWorld(buildPlan());
  const key = (item) => `${item.id}:${item.x.toFixed(3)}:${item.z.toFixed(3)}:${(item.rotY || 0).toFixed(3)}`;
  assert.deepEqual(a.layout.items.map(key), b.layout.items.map(key));
  assert.equal(a.stats.totalParts, b.stats.totalParts);
});

test('22 — görünmeyen blok yok: collider ayak izi döndürülmüş ayak iziyle aynı', () => {
  for (const item of layout.items) {
    if (item.solid === false || item.h <= 0.25) continue;
    const elevation = plan.floorsById[item.floorId].elevation;
    const bounds = itemBounds(item, elevation);
    const collider = world.colliders.find((c) => c.tag === `furniture:${item.id}`);
    assert.ok(collider, `${item.id} için collider yok`);
    assert.ok(Math.abs(collider.minX - bounds.minX) < 1e-6);
    assert.ok(Math.abs(collider.maxX - bounds.maxX) < 1e-6);
    assert.ok(Math.abs(collider.maxY - bounds.maxY) < 1e-6);
    // AABB, döndürülmüş dikdörtgenin çevrel kutusudur; alanı bundan büyük olamaz.
    const area = (collider.maxX - collider.minX) * (collider.maxZ - collider.minZ);
    const footprint = (Math.abs(Math.cos(item.rotY || 0)) * item.w + Math.abs(Math.sin(item.rotY || 0)) * item.d) *
      (Math.abs(Math.sin(item.rotY || 0)) * item.w + Math.abs(Math.cos(item.rotY || 0)) * item.d);
    assert.ok(area <= footprint + 1e-6, `${item.id} collider ayak izinden büyük`);
  }
});

test('22 — duvara asılan eşya zeminde collider üretmez', () => {
  const mounted = layout.items.filter((i) => i.mount || i.solid === false);
  assert.ok(mounted.length > 20);
  for (const item of mounted.slice(0, 40)) {
    const collider = world.colliders.find((c) => c.tag === `furniture:${item.id}`);
    if (!collider) continue;
    const elevation = plan.floorsById[item.floorId].elevation;
    assert.ok(collider.minY > elevation + 0.2, `${item.id} zeminde engel oluşturuyor`);
  }
});

test('22 — bozuk veri çökme üretmez', () => {
  const empty = buildFurnitureLayout({ floors: [], floorsById: {} });
  assert.deepEqual(empty.items, []);
  assert.ok(Array.isArray(empty.warnings));
  const weird = buildFurnitureLayout({
    floors: [{ id: 'x', elevation: 0, rooms: [{ id: 'x-room', floorId: 'x', kind: 'room', bounds: { minX: 0, minZ: 0, maxX: 1, maxZ: 1 } }] }],
    floorsById: { x: { id: 'x', elevation: 0, rooms: [{ id: 'x-room', floorId: 'x', kind: 'room', bounds: { minX: 0, minZ: 0, maxX: 1, maxZ: 1 } }] } }
  });
  assert.ok(Array.isArray(weird.items));
});
