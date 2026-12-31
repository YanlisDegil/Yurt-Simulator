/**
 * MASA TENİSİ MİNİ OYUNU (ALAN 13)
 *
 * Oda içinde sınırlı, düşük maliyetli top fiziği: yerçekimi, masa sekmesi, file
 * çarpması, zemin sekmesi ve oda sınırları. Top odadan (ve kattan) kaçmaz; kaçarsa
 * `resetBall()` topu servis noktasına alır.
 *
 * API bağımsızdır (Three.js/DOM yok): HUD ve 3B top görseli bu durumu okur.
 * `init/update/dispose` yaşam döngüsüne uyar; zamanlayıcı veya listener açmaz.
 */

import { seededRandom } from '../core/math.js';

export const TENNIS_DEFAULTS = Object.freeze({
  table: Object.freeze({ width: 2.74, depth: 1.52, height: 0.76 }),
  ballRadius: 0.02,
  gravity: 9.81,
  restitution: 0.62,
  netHeight: 0.1525,
  serveSpeed: 2.4,
  winScore: 11
});

/**
 * @param {{room: {minX:number,maxX:number,minZ:number,maxZ:number}, table?: {x:number,z:number}, seed?: number}} options
 */
export function createTennisGame(options = {}) {
  const room = options.room ?? { minX: -3, maxX: 3, minZ: -2, maxZ: 2 };
  const tableCenter = options.table ?? { x: (room.minX + room.maxX) / 2, z: (room.minZ + room.maxZ) / 2 };
  const cfg = { ...TENNIS_DEFAULTS, ...(options.config || {}) };
  const rand = seededRandom(options.seed ?? 20261230);

  const halfWidth = cfg.table.width / 2;
  const halfDepth = cfg.table.depth / 2;
  const tableTop = cfg.table.height;

  const state = {
    running: false,
    score: { player: 0, opponent: 0 },
    rally: 0,
    lastPoint: null,
    ball: { x: tableCenter.x, y: tableTop + 0.3, z: tableCenter.z, vx: 0, vy: 0, vz: 0 }
  };

  /** Servis: top masanın 20 cm üstünde, hafif çapraz hızla bırakılır. */
  function resetBall(toward = 1) {
    const angle = (rand() - 0.5) * 0.4;
    state.ball = {
      x: tableCenter.x,
      y: tableTop + 0.28,
      z: tableCenter.z,
      vx: Math.sin(angle) * cfg.serveSpeed * 0.35,
      vy: 0.4,
      vz: Math.cos(angle) * cfg.serveSpeed * toward
    };
    state.rally = 0;
  }

  function onTable(ball) {
    return (
      Math.abs(ball.x - tableCenter.x) <= halfWidth &&
      Math.abs(ball.z - tableCenter.z) <= halfDepth
    );
  }

  function point(side) {
    state.score[side] += 1;
    state.lastPoint = side;
    resetBall(side === 'player' ? 1 : -1);
  }

  /** Topun oda dışına çıkmasını engeller; çıkarsa sayı verir. */
  function contain(ball) {
    const margin = 0.05;
    const outside =
      ball.x < room.minX + margin ||
      ball.x > room.maxX - margin ||
      ball.z < room.minZ + margin ||
      ball.z > room.maxZ - margin;
    if (!outside) return false;
    // Hangi tarafa kaçtıysa karşı taraf sayı alır.
    const towardPlayer = ball.z < tableCenter.z;
    point(towardPlayer ? 'opponent' : 'player');
    return true;
  }

  function step(dt) {
    if (!state.running) return state.ball;
    const ball = state.ball;
    ball.vy -= cfg.gravity * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    // Masa sekmesi: masa üstüne inen top yukarı sıçrar.
    if (ball.y <= tableTop + cfg.ballRadius && ball.y > tableTop - 0.06 && onTable(ball) && ball.vy < 0) {
      ball.y = tableTop + cfg.ballRadius;
      ball.vy = -ball.vy * cfg.restitution;
      ball.vx *= 0.985;
      ball.vz *= 0.985;
      state.rally += 1;
      if (Math.abs(ball.vy) < 0.25) ball.vy = 0.25;
    }

    // File: masanın ortasındaki ince engel.
    if (Math.abs(ball.z - tableCenter.z) < 0.02 && ball.y < tableTop + cfg.netHeight) {
      ball.vz = -ball.vz * 0.45;
      ball.y = Math.max(ball.y, tableTop + cfg.netHeight * 0.2);
    }

    // Zemin sekmesi (oda zemini).
    if (ball.y <= cfg.ballRadius) {
      ball.y = cfg.ballRadius;
      ball.vy = Math.abs(ball.vy) * 0.35;
      ball.vx *= 0.9;
      ball.vz *= 0.9;
      if (state.rally > 0 && Math.abs(ball.vy) < 0.2) {
        // Yere düşen top: ralli bitti.
        point(state.lastPoint === 'player' ? 'opponent' : 'player');
        return state.ball;
      }
    }

    // Duvarlardan sekme (oda sınırı içinde).
    if (ball.x <= room.minX + 0.1) {
      ball.x = room.minX + 0.1;
      ball.vx = Math.abs(ball.vx) * 0.5;
    } else if (ball.x >= room.maxX - 0.1) {
      ball.x = room.maxX - 0.1;
      ball.vx = -Math.abs(ball.vx) * 0.5;
    }
    if (ball.z <= room.minZ + 0.1) {
      ball.z = room.minZ + 0.1;
      ball.vz = Math.abs(ball.vz) * 0.5;
    } else if (ball.z >= room.maxZ - 0.1) {
      ball.z = room.maxZ - 0.1;
      ball.vz = -Math.abs(ball.vz) * 0.5;
    }

    contain(ball);
    return state.ball;
  }

  const api = {
    state,
    config: cfg,
    init() {
      resetBall(1);
      state.running = false;
      return api;
    },
    start() {
      state.running = true;
      if (state.ball.vy === 0 && state.ball.y <= tableTop + 0.02) resetBall(1);
      return api;
    },
    stop() {
      state.running = false;
      return api;
    },
    reset() {
      state.score = { player: 0, opponent: 0 };
      state.lastPoint = null;
      state.running = false;
      resetBall(1);
      return api;
    },
    resetBall,
    update(dtSeconds) {
      const dt = Math.min(0.05, Math.max(0, dtSeconds));
      // Kararlılık: büyük dt'lerde tek adımda 8 alt adım.
      const steps = Math.max(1, Math.ceil(dt / 0.0125));
      for (let i = 0; i < steps; i += 1) step(dt / steps);
      return state;
    },
    /** Test ve HUD için: top oda sınırları içinde mi? */
    ballInRoom() {
      const b = state.ball;
      return b.x >= room.minX && b.x <= room.maxX && b.z >= room.minZ && b.z <= room.maxZ && b.y >= -0.01;
    },
    dispose() {
      state.running = false;
    }
  };

  api.init();
  return api;
}
