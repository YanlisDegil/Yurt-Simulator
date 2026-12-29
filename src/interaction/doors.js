import * as THREE from "three";

const CLOSED_ANGLE = -Math.PI / 2;
const SWING_ANGLE = Math.PI / 2;
const DOOR_THICKNESS = 0.075;
const pointA = new THREE.Vector3();
const pointB = new THREE.Vector3();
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

export function doorBlocksPosition(door, x, z, radius) {
  const segment = getDoorSegment(door, door.userData.progress);
  const clearance = radius + DOOR_THICKNESS * 0.8;
  return pointSegmentDistanceSquared(x, z, segment.ax, segment.az, segment.bx, segment.bz) < clearance * clearance;
}

function sweepBlocked(door, x, z, radius, targetProgress) {
  const start = door.userData.progress;
  const clearance = radius + DOOR_THICKNESS * 0.8;
  const steps = 18;
  for (let i = 0; i <= steps; i += 1) {
    const progress = start + (targetProgress - start) * (i / steps);
    const segment = getDoorSegment(door, progress);
    if (pointSegmentDistanceSquared(x, z, segment.ax, segment.az, segment.bx, segment.bz) < clearance * clearance) {
      getDoorSegment(door, start);
      return true;
    }
  }
  getDoorSegment(door, start);
  return false;
}

export function requestDoorToggle(door, player, radius, report) {
  if (!door || door.userData.animating) return false;
  const target = door.userData.progress > 0.5 ? 0 : 1;
  if (sweepBlocked(door, player.x, player.z, radius, target)) {
    report(door.userData.label + " kapısının hareket alanı dolu. Biraz geri çekil.");
    return false;
  }
  door.userData.targetProgress = target;
  door.userData.animating = true;
  return true;
}

export function updateDoors(doors, dt, player, radius, report) {
  const speed = 2.5;
  for (const door of doors) {
    const state = door.userData;
    if (!state.animating) continue;
    const direction = state.targetProgress > state.progress ? 1 : -1;
    const next = direction > 0
      ? Math.min(state.targetProgress, state.progress + speed * dt)
      : Math.max(state.targetProgress, state.progress - speed * dt);

    let blocked = false;
    const substeps = 5;
    for (let sample = 1; sample <= substeps; sample += 1) {
      const sampleProgress = state.progress + (next - state.progress) * (sample / substeps);
      const segment = getDoorSegment(door, sampleProgress);
      if (pointSegmentDistanceSquared(player.x, player.z, segment.ax, segment.az, segment.bx, segment.bz)
        < (radius + DOOR_THICKNESS * 0.8) ** 2) {
        blocked = true;
        break;
      }
    }

    if (blocked) {
      getDoorSegment(door, state.progress);
      state.targetProgress = state.progress;
      state.animating = false;
      report(state.label + " kapısı oyuncuyla çakışacağı için durduruldu.");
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