/**
 * NPC DAVRANIŞI — program → durak → yürüyüş → diyalog.
 *
 * Saf simülasyon: Three.js/DOM yok. Konum, yön ve durum burada hesaplanır;
 * çizim `src/render/npc-render.js`, arayüz `src/ui/dialogue.js` tarafından yapılır.
 *
 * Yürüyüş yolu: oda → en yakın kapı → koridor ekseni (x=0) → hedef kapı → hedef.
 * Kapılar otomatik açılır: `onDoorApproach({ npcId, x, z, floorId, doorId })` kancası verilirse
 * NPC kapıya 1.6 m kalınca çağrılır (oyuncu kapıyı açmış gibi davranır).
 */

import { NPC_DEFINITIONS, stationFor, npcById } from '../world/npc-spec.js';
import { windowAt } from './clock.js';

const TALK_RANGE = 2.4;
const TALK_DOT = 0.15;
const ARRIVE_EPS = 0.08;
const DOOR_TRIGGER = 1.6;

function floorOf(plan, floorId) {
  return plan.floorsById?.get?.(floorId) || plan.floors.find((f) => f.id === floorId);
}

function corridorX(plan, floorId) {
  const floor = floorOf(plan, floorId);
  const corridor = floor?.rooms.find((room) => room.kind === 'corridor');
  if (!corridor) return 0;
  return (corridor.bounds.minX + corridor.bounds.maxX) / 2;
}

function nearestDoor(plan, floorId, x, z) {
  const doors = (plan.doors || []).filter((door) => door.floorId === floorId);
  if (!doors.length) return null;
  let best = null;
  let bestDistance = Infinity;
  for (const door of doors) {
    const dx = door.center.x - x;
    const dz = door.center.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = door;
    }
  }
  return best;
}

/** Oda → oda yolu (aynı kat). Aynı odadaysa doğrudan. */
export function planRoute(plan, floorId, from, to) {
  if (from.roomId && from.roomId === to.roomId) {
    return [{ x: to.x, z: to.z }];
  }
  const cx = corridorX(plan, floorId);
  const doorFrom = nearestDoor(plan, floorId, from.x, from.z);
  const doorTo = nearestDoor(plan, floorId, to.x, to.z);
  const points = [];
  if (doorFrom) {
    points.push({ x: doorFrom.center.x, z: doorFrom.center.z, doorId: doorFrom.id });
    points.push({ x: cx, z: doorFrom.center.z });
  }
  if (doorTo) {
    points.push({ x: cx, z: doorTo.center.z });
    points.push({ x: doorTo.center.x, z: doorTo.center.z, doorId: doorTo.id });
  } else if (points.length) {
    points.push({ x: cx, z: to.z });
  }
  points.push({ x: to.x, z: to.z });
  return points;
}

/**
 * @param {{plan: object, definitions?: Array, onDoorApproach?: Function}} options
 */
/** NPC gövde yarıçapı/yüksekliği (oyuncunun kapsülünden biraz ince). */
const NPC_RADIUS = 0.26;
const NPC_HEIGHT = 1.7;

export function createNpcSystem({ plan, definitions = NPC_DEFINITIONS, onDoorApproach = null, physics = null } = {}) {
  const npcs = definitions.map((definition) => {
    // Başlangıç: ev durağı. İlk karede program durağı farklıysa yürümeye başlar.
    const station = definition.stations._default || stationFor(definition, 'free');
    const floor = floorOf(plan, definition.floorId);
    return {
      definition,
      id: definition.id,
      name: definition.name,
      x: station.x,
      z: station.z,
      y: floor ? floor.elevation : 0,
      rotY: station.rotY || 0,
      state: 'idle',
      stationId: 'init',
      roomId: station.roomId,
      path: [],
      pathIndex: 0,
      walking: 0,
      talkNode: null,
      talkPartner: false,
      clockLabel: '',
      lastDoorId: null,
      pose: station.pose || 'stand',
      seat: station.seat ? { ...station.seat } : null,
      seatId: station.seatId || null,
      stationPose: station.pose || 'stand',
      stationSeat: station.seat ? { ...station.seat } : null,
      stationSeatId: station.seatId || null,
      idlePhase: definition.id.charCodeAt(0) * 0.7
    };
  });

  let lastPhase = null;
  let talkingId = null;

  function stationKey(definition, phaseId) {
    const station = stationFor(definition, phaseId);
    return `${station.roomId}:${station.x.toFixed(2)}:${station.z.toFixed(2)}`;
  }

  function setStation(npc, phaseId, phaseChanged) {
    const station = stationFor(npc.definition, phaseId);
    const key = stationKey(npc.definition, phaseId);
    if (!phaseChanged && npc.stationId === key) return;
    const from = { roomId: npc.roomId, x: npc.x, z: npc.z };
    const target = { roomId: station.roomId, x: station.x, z: station.z };
    const path = planRoute(plan, npc.definition.floorId, from, target);
    npc.stationId = key;
    npc.roomId = station.roomId;
    npc.path = path;
    npc.pathIndex = 0;
    npc.arriveRotY = station.rotY || 0;
    npc.state = path.length ? 'walk' : 'idle';
    npc.stationLabel = station.label;
    // r22 — kot: oturma/yatma. Yürürken kot UYGULANMAZ (ayakta yürür); hedefe
    // varınca oturur/yatar. Aksi hâlde uzaktaki sandalyeye doğru kayardı.
    npc.stationPose = station.pose || 'stand';
    npc.stationSeat = station.seat ? { ...station.seat } : null;
    npc.stationSeatId = station.seatId || null;
    applyStationPose(npc);
  }

  /** Yürüyüş durumuna göre kotu uygular: yalnız dururken/konuşurken. */
  function applyStationPose(npc) {
    const seated = npc.state !== 'walk';
    npc.pose = seated ? npc.stationPose || 'stand' : 'stand';
    npc.seat = seated && npc.stationSeat ? { ...npc.stationSeat } : null;
    npc.seatId = seated ? npc.stationSeatId || null : null;
  }

  /** Gövde bir katı kutunun içindeyse en yakın boş noktaya kaydır (spiral). */
  function snapFree(npc) {
    if (!physics) return;
    const floorY = plan.floorsById[npc.definition.floorId]?.elevation ?? 0;
    if (physics.isFree(npc.x, floorY, npc.z, NPC_RADIUS, NPC_HEIGHT)) return;
    for (let r = 0.12; r <= 1.6; r += 0.12) {
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        const x = npc.x + Math.cos(angle) * r;
        const z = npc.z + Math.sin(angle) * r;
        if (physics.isFree(x, floorY, z, NPC_RADIUS, NPC_HEIGHT)) {
          npc.x = x;
          npc.z = z;
          return;
        }
      }
    }
  }

  function update(dt, { clockMinutes, playerPosition = null } = {}) {
    const phase = windowAt(clockMinutes);
    const phaseChanged = phase.id !== lastPhase;
    lastPhase = phase.id;

    for (const npc of npcs) {
      setStation(npc, phase.id, phaseChanged);
      npc.clockLabel = phase.label;

      // Konuşma sırasında yürümez; oyuncuya döner.
      if (talkingId === npc.id) {
        npc.state = 'talk';
        // Oturan/yatan kişi gövdesini çevirmez (sandalyeden düşer); başını çevirir
        // (`npc-render` bakış IK'sı zaten oyuncuyu izler).
        if (playerPosition && npc.pose === 'stand') {
          npc.rotY = Math.atan2(playerPosition.x - npc.x, playerPosition.z - npc.z);
        }
        continue;
      }
      if (npc.state === 'talk') npc.state = 'idle';
      snapFree(npc);

      if (npc.state === 'walk' && npc.path.length) {
        let budget = npc.definition.speed * dt;
        const floorY = plan.floorsById[npc.definition.floorId]?.elevation ?? 0;
        const free = (x, z) =>
          !physics || physics.isFree(x, floorY, z, NPC_RADIUS, NPC_HEIGHT);
        npc.walking += dt;
        while (budget > 0 && npc.pathIndex < npc.path.length) {
          const point = npc.path[npc.pathIndex];
          const dx = point.x - npc.x;
          const dz = point.z - npc.z;
          const distance = Math.hypot(dx, dz);
          if (distance <= ARRIVE_EPS) {
            npc.pathIndex += 1;
            continue;
          }
          if (point.doorId && point.doorId !== npc.lastDoorId && distance < DOOR_TRIGGER) {
            npc.lastDoorId = point.doorId;
            onDoorApproach?.({
              npcId: npc.id,
              x: npc.x,
              z: npc.z,
              floorId: npc.definition.floorId,
              doorId: point.doorId
            });
          }
          const step = Math.min(budget, distance);
          const nx = npc.x + (dx / distance) * step;
          const nz = npc.z + (dz / distance) * step;
          // Mobilya/duvar içinden yürümesin: önce düz adım, sonra eksen kaydırma.
          if (free(nx, nz)) {
            npc.x = nx;
            npc.z = nz;
          } else if (free(nx, npc.z)) {
            npc.x = nx;
          } else if (free(npc.x, nz)) {
            npc.z = nz;
          } else {
            // Yol tıkalı: bekle, uzun süre tıkalıysa bu durağı atla.
            npc.blockedSeconds = (npc.blockedSeconds || 0) + dt;
            npc.blocked = true;
            if (npc.blockedSeconds > 1.2) {
              npc.pathIndex += 1;
              npc.blockedSeconds = 0;
            }
            break;
          }
          npc.blocked = false;
          npc.blockedSeconds = 0;
          npc.rotY = Math.atan2(dx, dz);
          budget -= step;
          if (step >= distance - ARRIVE_EPS) {
            npc.pathIndex += 1;
          }
        }
        if (npc.pathIndex >= npc.path.length) {
          npc.path = [];
          npc.pathIndex = 0;
          npc.state = 'idle';
          npc.rotY = npc.arriveRotY ?? npc.rotY;
          npc.lastDoorId = null;
          applyStationPose(npc);
        }
      } else {
        npc.walking = 0;
        // Nefes alma/etrafa bakma: deterministik küçük salınım.
        npc.idlePhase += dt * 0.6;
      }
      // Yürüyüş sonrası kalan örtüşme varsa düzelt (görsel olarak mobilyaya girmesin).
      snapFree(npc);
    }
    return npcs;
  }

  function list() {
    return npcs.map((npc) => ({
      id: npc.id,
      name: npc.name,
      floorId: npc.definition.floorId,
      role: npc.definition.role,
      tag: npc.definition.tag,
      x: npc.x,
      y: npc.y,
      z: npc.z,
      rotY: npc.rotY,
      state: npc.state,
      walking: npc.state === 'walk',
      pose: npc.pose || 'stand',
      seat: npc.seat ? { ...npc.seat } : null,
      seatId: npc.seatId || null,
      stationLabel: npc.stationLabel || '',
      clockLabel: npc.clockLabel,
      idlePhase: npc.idlePhase
    }));
  }

  /** Oyuncunun baktığı/yanında duran NPC. */
  function pick(playerPosition, forward) {
    if (!playerPosition) return null;
    let best = null;
    let bestScore = Infinity;
    for (const npc of npcs) {
      const dy = Math.abs(playerPosition.y - (npc.y + 0.9));
      if (dy > 2.2) continue;
      const dx = npc.x - playerPosition.x;
      const dz = npc.z - playerPosition.z;
      const distance = Math.hypot(dx, dz);
      if (distance > TALK_RANGE) continue;
      if (forward) {
        const length = Math.hypot(forward.x, forward.z) || 1;
        const dot = (dx / (distance || 1)) * (forward.x / length) + (dz / (distance || 1)) * (forward.z / length);
        if (distance > 1.2 && dot < TALK_DOT) continue;
      }
      if (distance < bestScore) {
        bestScore = distance;
        best = { id: npc.id, name: npc.name, role: npc.definition.role, distance };
      }
    }
    return best;
  }

  function beginTalk(id, nodeId = 'start') {
    const npc = npcs.find((entry) => entry.id === id);
    if (!npc) return null;
    talkingId = id;
    npc.state = 'talk';
    npc.talkNode = nodeId;
    return npc;
  }

  function endTalk() {
    const npc = npcs.find((entry) => entry.id === talkingId);
    if (npc) {
      npc.state = 'idle';
      npc.talkNode = null;
    }
    talkingId = null;
  }

  function talking() {
    return talkingId;
  }

  function get(id) {
    return npcs.find((npc) => npc.id === id) || null;
  }

  return {
    update,
    list,
    pick,
    beginTalk,
    endTalk,
    talking,
    get,
    count: npcs.length,
    definitions
  };
}

export function npcDefinition(id) {
  return npcById(id);
}
