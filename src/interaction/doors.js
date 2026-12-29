import * as THREE from "three";

const CLOSED_ANGLE = -Math.PI / 2;
const SWING_ANGLE = Math.PI / 2;
const DOOR_THICKNESS = 0.075;
const pointA = new THREE.Vector3();
const pointB = new THREE.Vector3();
const doorWorldPosition = new THREE.Vector3();
const segmentScratch = { ax: 0, az: 0, bx: 0, bz: 0 };

export function createDoor({ parent, side, label, hingeX, hingeZ, width, height, materials, makeBox }) {
  const root = new THREE.Group();
  root.position.set(hingeX, 0, hingeZ);
  root.rotation.y = CLOSED_ANGLE;
  root.userData = {
    side, label, width, height, progress: 0, targetProgress: 0,
    animating: false, leaf: null
  };
  parent.add(root);

  const leaf = makeBox(root, width / 2, height / 2, 0, width, height, DOOR_THICKNESS, materials.door, false, true);
  leaf.userData.doorRoot = root;
  root.userData.leaf = leaf;

  makeBox(root, width / 2, height - 0.42, DOOR_THICKNESS / 2 + 0.012, width * 0.78, 0.035, 0.012, materials.doorAccent, false, false);
  makeBox(root, width / 2, 0.38, DOOR_THICKNESS / 2 + 0.012, width * 0.78, 0.035, 0.012, materials.doorAccent, false, false);

  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), materials.metal);
  handle.position.set(width * 0.82, 1.03, side * 0.055);
  root.add(handle);
  return root;
}

function getDoorSegment(door, progress) {
  door.rotation.y = CLOSED_ANGLE + door.userData.side * SWING_ANGLE * progress;
  door.updateMatrixWorld(true);
  door.localToWorld(pointA.set(0, 0, 0));
  door.localToWorld(pointB.set(door.userData.width, 0, 0));
  segmentScratch.ax = pointA.x;
  segmentScratch.az = pointA.z;
  segmentScratch.bx = pointB.x;
  segmentScratch.bz = pointB.z;
  return segmentScratch;
}

function pointSegmentDistanceSquared(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lengthSq = vx * vx + vz * vz;
  const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lengthSq)) : 0;
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

function segmentIntersectsExpandedBounds(ax, az, bx, bz, bounds, padding) {
  const minX = bounds.minX - padding;
  const maxX = bounds.maxX + padding;
  const minZ = bounds.minZ - padding;
  const maxZ = bounds.maxZ + padding;
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;
  const clips = [
    [-dx, ax - minX],
    [dx, maxX - ax],
    [-dz, az - minZ],
    [dz, maxZ - az]
  ];
  for (const [p, q] of clips) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) tMin = Math.max(tMin, t);
    else tMax = Math.min(tMax, t);
    if (tMin > tMax) return false;
  }
  return true;
}

function verticalDoorRange(door) {
  door.getWorldPosition(doorWorldPosition);
  return { minY: doorWorldPosition.y, maxY: doorWorldPosition.y + door.userData.height };
}

function doorHitsStaticCollider(door, segment, bounds) {
  const vertical = verticalDoorRange(door);
  if (bounds.maxY <= vertical.minY + 0.03 || bounds.minY >= vertical.maxY - 0.03) return false;

  // Ignore the hinge and latch tips where the leaf intentionally meets its jamb.
  const dx = segment.bx - segment.ax;
  const dz = segment.bz - segment.az;
  const length = Math.hypot(dx, dz);
  const trim = Math.min(0.16, length * 0.18);
  const ux = length > 0 ? dx / length : 0;
  const uz = length > 0 ? dz / length : 0;
  return segmentIntersectsExpandedBounds(
    segment.ax + ux * trim, segment.az + uz * trim,
    segment.bx - ux * trim, segment.bz - uz * trim,
    bounds, DOOR_THICKNESS * 0.65
  );
}

export function doorBlocksPosition(door, x, z, radius, feetY = 0, playerHeight = 1.72) {
  const vertical = verticalDoorRange(door);
  if (vertical.maxY <= feetY + 0.08 || vertical.minY >= feetY + playerHeight) return false;
  const segment = getDoorSegment(door, door.userData.progress);
  const clearance = radius + DOOR_THICKNESS * 0.8;
  return pointSegmentDistanceSquared(x, z, segment.ax, segment.az, segment.bx, segment.bz) < clearance * clearance;
}

function sweepBlocked(door, x, z, radius, targetProgress, colliders = []) {
  const start = door.userData.progress;
  const playerClearance = radius + DOOR_THICKNESS * 0.8;
  const steps = 24;
  for (let i = 0; i <= steps; i += 1) {
    const progress = start + (targetProgress - start) * (i / steps);
    const segment = getDoorSegment(door, progress);

    if (pointSegmentDistanceSquared(x, z, segment.ax, segment.az, segment.bx, segment.bz)
      < playerClearance * playerClearance) {
      getDoorSegment(door, start);
      return { blocked: true, reason: "player" };
    }

    for (const bounds of colliders) {
      if (doorHitsStaticCollider(door, segment, bounds)) {
        getDoorSegment(door, start);
        return { blocked: true, reason: "scene" };
      }
    }
  }
  getDoorSegment(door, start);
  return { blocked: false, reason: null };
}

export function requestDoorToggle(door, player, radius, report, colliders = []) {
  if (!door || door.userData.animating) return false;
  const target = door.userData.progress > 0.5 ? 0 : 1;
  const sweep = sweepBlocked(door, player.x, player.z, radius, target, colliders);
  if (sweep.blocked) {
    report(sweep.reason === "player"
      ? door.userData.label + " kapısının hareket alanında bulunuyorsun. Biraz geri çekil."
      : door.userData.label + " kapısının kanadı duvar veya sabit eşyayla çakışıyor; açılma engellendi.");
    return false;
  }
  door.userData.targetProgress = target;
  door.userData.animating = true;
  return true;
}

export function updateDoors(doors, dt, player, radius, report, colliders = []) {
  const speed = 2.5;
  for (const door of doors) {
    const state = door.userData;
    if (!state.animating) continue;
    const direction = state.targetProgress > state.progress ? 1 : -1;
    const next = direction > 0
      ? Math.min(state.targetProgress, state.progress + speed * dt)
      : Math.max(state.targetProgress, state.progress - speed * dt);

    let blocked = null;
    const substeps = 8;
    for (let sample = 1; sample <= substeps; sample += 1) {
      const sampleProgress = state.progress + (next - state.progress) * (sample / substeps);
      const segment = getDoorSegment(door, sampleProgress);
      const playerVertical = verticalDoorRange(door);
      const playerOverlaps = playerVertical.maxY > player.y + 0.08
        && playerVertical.minY < player.y + (player.height || 1.72);
      if (playerOverlaps && pointSegmentDistanceSquared(player.x, player.z, segment.ax, segment.az, segment.bx, segment.bz)
        < (radius + DOOR_THICKNESS * 0.8) ** 2) {
        blocked = "player";
        break;
      }
      if (colliders.some((bounds) => doorHitsStaticCollider(door, segment, bounds))) {
        blocked = "scene";
        break;
      }
    }

    if (blocked) {
      getDoorSegment(door, state.progress);
      state.targetProgress = state.progress;
      state.animating = false;
      report(blocked === "player"
        ? state.label + " kapısı oyuncuyla çakışacağı için durduruldu."
        : state.label + " kapısı sabit bir nesneye çarpmamak için durduruldu.");
      continue;
    }

    state.progress = next;
    getDoorSegment(door, state.progress);
    if (Math.abs(state.progress - state.targetProgress) < 0.0001) {
      state.progress = state.targetProgress;
      state.animating = false;
      report(state.label + (state.progress > 0.5 ? " kapısı açıldı." : " kapısı kapandı."));
    }
  }
}

export function getDoorMeshes(doors) {
  return doors.map((door) => door.userData.leaf);
}
