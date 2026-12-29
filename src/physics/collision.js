/**
 * ÇARPIŞMA DÜNYASI — yatay itme, basamak tırmanma, düşme ve tavan kontrolü.
 *
 * Dünya 1 birim = 1 metre. Oyuncu dikey bir kapsül (silindir) olarak modellenir:
 * yarıçap `radius`, ayak yüksekliği `y`, boy `height`. Görsel dünya ile fizik
 * dünyası aynı kaynaktan (architecture.js + furniture.js) üretilen kutulardır.
 *
 * Kutular: { minX, maxX, minY, maxY, minZ, maxZ }
 * Yürüme yüzeyleri: { minX, maxX, minZ, maxZ, y, tag }
 *
 * Hiçbir Three.js / DOM bağımlılığı yoktur; Node testlerinde doğrudan çalışır.
 */

const EPS = 1e-4;

function key(cx, cz) {
  return `${cx},${cz}`;
}

function buildGrid(items, cellSize, getBounds) {
  const grid = new Map();
  for (let i = 0; i < items.length; i += 1) {
    const b = getBounds(items[i]);
    const minCx = Math.floor(b.minX / cellSize);
    const maxCx = Math.floor(b.maxX / cellSize);
    const minCz = Math.floor(b.minZ / cellSize);
    const maxCz = Math.floor(b.maxZ / cellSize);
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cz = minCz; cz <= maxCz; cz += 1) {
        const k = key(cx, cz);
        let bucket = grid.get(k);
        if (!bucket) {
          bucket = [];
          grid.set(k, bucket);
        }
        bucket.push(i);
      }
    }
  }
  return grid;
}

function queryGrid(grid, items, cellSize, minX, maxX, minZ, maxZ) {
  const out = [];
  const seen = new Set();
  const minCx = Math.floor(minX / cellSize);
  const maxCx = Math.floor(maxX / cellSize);
  const minCz = Math.floor(minZ / cellSize);
  const maxCz = Math.floor(maxZ / cellSize);
  for (let cx = minCx; cx <= maxCx; cx += 1) {
    for (let cz = minCz; cz <= maxCz; cz += 1) {
      const bucket = grid.get(key(cx, cz));
      if (!bucket) continue;
      for (const index of bucket) {
        if (seen.has(index)) continue;
        seen.add(index);
        out.push(items[index]);
      }
    }
  }
  return out;
}

export function createPhysicsWorld({ colliders = [], walkables = [], cellSize = 4 } = {}) {
  const solid = colliders.map((c) => ({
    minX: c.minX, maxX: c.maxX,
    minY: c.minY, maxY: c.maxY,
    minZ: c.minZ, maxZ: c.maxZ,
    tag: c.tag || ''
  }));
  const dynamic = new Map();
  const floors = walkables.map((w, index) => ({
    minX: w.minX, maxX: w.maxX,
    minZ: w.minZ, maxZ: w.maxZ,
    y: w.y,
    tag: w.tag || '',
    index
  }));

  let solidGrid = buildGrid(solid, cellSize, (b) => b);
  const floorGrid = buildGrid(floors, cellSize, (b) => b);

  function refreshDynamic() {
    solid.length = 0;
    for (const c of colliders) {
      solid.push({
        minX: c.minX, maxX: c.maxX,
        minY: c.minY, maxY: c.maxY,
        minZ: c.minZ, maxZ: c.maxZ,
        tag: c.tag || ''
      });
    }
    for (const box of dynamic.values()) if (box) solid.push({ ...box });
    solidGrid = buildGrid(solid, cellSize, (b) => b);
  }

  /**
   * Hareketli (kapı kanadı gibi) bir kutu ekler/günceller. `null` kutuyu kaldırır.
   */
  function setDynamicBox(id, box) {
    if (!box) dynamic.delete(id);
    else dynamic.set(id, box);
    refreshDynamic();
  }

  function boxesNear(minX, maxX, minZ, maxZ) {
    return queryGrid(solidGrid, solid, cellSize, minX, maxX, minZ, maxZ);
  }

  /**
   * (x, z) altında, `fromY`'den en fazla `stepUp` yukarıda kalan en yüksek yürüme yüzeyi.
   * Dönen değer: { y, tag } veya null.
   */
  function floorAt(x, z, fromY, stepUp = 0.35) {
    const list = queryGrid(floorGrid, floors, cellSize, x, x, z, z);
    let best = null;
    for (const f of list) {
      if (x < f.minX - EPS || x > f.maxX + EPS) continue;
      if (z < f.minZ - EPS || z > f.maxZ + EPS) continue;
      if (f.y > fromY + stepUp + EPS) continue;
      if (!best || f.y > best.y) best = f;
    }
    return best ? { y: best.y, tag: best.tag } : null;
  }

  /** (x, z) noktasında, `fromY`'nin üstünde kalan en alçak engelin alt yüzü. */
  function ceilingAt(x, z, fromY, radius = 0.01) {
    const list = boxesNear(x - radius, x + radius, z - radius, z + radius);
    let lowest = Infinity;
    for (const b of list) {
      if (x + radius <= b.minX || x - radius >= b.maxX) continue;
      if (z + radius <= b.minZ || z - radius >= b.maxZ) continue;
      if (b.minY < fromY + 0.05) continue;
      if (b.minY < lowest) lowest = b.minY;
    }
    return lowest;
  }

  /** Kapsül, verilen konumda hiçbir katı kutuyla kesişiyor mu? */
  function overlapsSolid(x, feetY, z, radius, height, ignoreBelow = 0) {
    const list = boxesNear(x - radius, x + radius, z - radius, z + radius);
    for (const b of list) {
      if (x + radius <= b.minX + EPS || x - radius >= b.maxX - EPS) continue;
      if (z + radius <= b.minZ + EPS || z - radius >= b.maxZ - EPS) continue;
      if (b.maxY <= feetY + ignoreBelow + EPS) continue;
      if (b.minY >= feetY + height - EPS) continue;
      return b;
    }
    return null;
  }

  function isFree(x, feetY, z, radius, height, ignoreBelow = 0) {
    return !overlapsSolid(x, feetY, z, radius, height, ignoreBelow);
  }

  /**
   * Yatay hareketi çözer: eksen ayrık kaydırma + basamak tırmanma.
   * state: { x, y, z } (y = ayak yüksekliği)
   */
  function moveHorizontal(state, dx, dz, radius, height, stepUp = 0.35) {
    let { x, y, z } = state;
    let steppedUp = false;
    let blocked = false;

    const tryAxis = (nx, nz) => {
      if (isFree(nx, y, nz, radius, height, stepUp)) return { x: nx, z: nz };
      // Basamak tırmanma: 5 cm adımlarla yukarı bak
      for (let lift = 0.05; lift <= stepUp + EPS; lift += 0.05) {
        const floor = floorAt(nx, nz, y + lift, EPS);
        if (!floor) continue;
        if (floor.y > y + stepUp + EPS) continue;
        if (!isFree(nx, floor.y, nz, radius, height, 0)) continue;
        const ceil = ceilingAt(nx, nz, floor.y, radius);
        if (ceil < floor.y + height) continue;
        steppedUp = true;
        y = floor.y;
        return { x: nx, z: nz };
      }
      blocked = true;
      return null;
    };

    if (dx !== 0 || dz !== 0) {
      const both = tryAxis(x + dx, z + dz);
      if (both) {
        x = both.x;
        z = both.z;
      } else {
        const onlyX = dx !== 0 ? tryAxis(x + dx, z) : null;
        if (onlyX) {
          x = onlyX.x;
          z = onlyX.z;
        } else {
          const onlyZ = dz !== 0 ? tryAxis(x, z + dz) : null;
          if (onlyZ) {
            x = onlyZ.x;
            z = onlyZ.z;
          }
        }
      }
    }

    // Basamak üstüne otur: merkezin altındaki yüzey ayak seviyesinden yüksekse çık.
    if (!steppedUp) {
      const support = floorAt(x, z, y, stepUp);
      if (support && support.y > y + EPS) {
        const ceil = ceilingAt(x, z, support.y, radius);
        if (ceil >= support.y + height) {
          y = support.y;
          steppedUp = true;
        }
      }
    }

    return { x, y, z, steppedUp, blocked };
  }

  /**
   * Dikey hareket: yerçekimi + zemin yapışması.
   * state: { x, y, z, vy }
   */
  function moveVertical(state, dt, gravity = 18, jumpSpeed = 4.4, radius = 0.28, height = 1.72) {
    let { y, vy } = state;
    const groundedFloor = floorAt(state.x, state.z, y, 0.02);
    const grounded = groundedFloor !== null && Math.abs(groundedFloor.y - y) < 0.02;

    if (vy <= 0) {
      // Basamak inişi: bir adım aşağıdaki yüzeye yapış, zıplama/sarsıntı olmasın.
      const below = floorAt(state.x, state.z, y, 0.02);
      const drop = below ? y - below.y : Infinity;
      const stepDown = 0.38;
      if (below && drop <= stepDown && y - below.y >= -0.001) {
        return { y: below.y, vy: 0, grounded: true, floor: below };
      }
    }

    if (grounded && vy <= 0) {
      vy = 0;
      y = groundedFloor.y;
      return { y, vy, grounded: true, floor: groundedFloor };
    }

    vy -= gravity * dt;
    let nextY = y + vy * dt;

    if (vy > 0) {
      // Tavan: baş üstü engel
      const ceil = ceilingAt(state.x, state.z, y, radius);
      if (nextY + height > ceil) {
        nextY = Math.max(y, ceil - height);
        vy = 0;
      }
    } else {
      const floor = floorAt(state.x, state.z, y, 0);
      if (floor && nextY <= floor.y) {
        nextY = floor.y;
        vy = 0;
        return { y: nextY, vy, grounded: true, floor, landed: true };
      }
    }

    return { y: nextY, vy, grounded: false, floor: null };
  }

  return {
    setDynamicBox,
    refreshDynamic,
    floorAt,
    ceilingAt,
    isFree,
    overlapsSolid,
    moveHorizontal,
    moveVertical,
    get colliderCount() {
      return solid.length;
    },
    get walkableCount() {
      return floors.length;
    }
  };
}
