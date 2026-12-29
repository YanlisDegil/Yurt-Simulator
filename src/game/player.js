import * as THREE from "three";
import { CONFIG } from "../config.js?v=20261229-runtime-diagnostic-1";
import { doorBlocksPosition } from "../interaction/doors.js?v=20261229-runtime-diagnostic-1";

export function createPlayer(camera, colliders, doors) {
  const state = {
    x: 0,
    z: 8.2,
    yaw: 0,
    pitch: 0,
    radius: CONFIG.player.radius,
    height: CONFIG.player.height,
    eyeHeight: CONFIG.player.eyeHeight,
    speed: CONFIG.player.speed
  };
  const movement = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const reusablePoint = new THREE.Vector3();

  function collidesWithWorld(x, z) {
    const minX = -CONFIG.world.corridorWidth / 2 - CONFIG.world.roomWidth - 0.3;
    const maxX = CONFIG.world.corridorWidth / 2 + CONFIG.world.roomWidth + 0.3;
    const minZ = CONFIG.world.corridorStartZ - 0.2;
    const maxZ = CONFIG.world.corridorEndZ + 0.2;
    if (x < minX || x > maxX || z < minZ || z > maxZ) return true;

    for (const bounds of colliders) {
      if (bounds.maxY < 0.15 || bounds.minY > state.height) continue;
      const nearestX = Math.max(bounds.minX, Math.min(x, bounds.maxX));
      const nearestZ = Math.max(bounds.minZ, Math.min(z, bounds.maxZ));
      const dx = x - nearestX;
      const dz = z - nearestZ;
      if (dx * dx + dz * dz < state.radius * state.radius) return true;
    }

    for (const door of doors) {
      if (doorBlocksPosition(door, x, z, state.radius)) return true;
    }
    return false;
  }

  function move(dx, dz) {
    const distance = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(distance / 0.08));
    const stepX = dx / steps;
    const stepZ = dz / steps;

    for (let i = 0; i < steps; i += 1) {
      const nextX = state.x + stepX;
      if (!collidesWithWorld(nextX, state.z)) state.x = nextX;

      const nextZ = state.z + stepZ;
      if (!collidesWithWorld(state.x, nextZ)) state.z = nextZ;
    }
  }

  function update(input, dt) {
    state.yaw = input.yaw;
    state.pitch = input.pitch;

    let forward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0) - input.moveY;
    let strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.moveX;
    const length = Math.hypot(strafe, forward);
    if (length > 1) {
      strafe /= length;
      forward /= length;
    }

    movement.set(strafe, 0, -forward);
    movement.applyAxisAngle(up, state.yaw);
    move(movement.x * state.speed * dt, movement.z * state.speed * dt);

    camera.position.set(state.x, state.eyeHeight, state.z);
    camera.rotation.order = "YXZ";
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
  }

  function position() {
    reusablePoint.set(state.x, 0, state.z);
    return reusablePoint;
  }

  camera.position.set(state.x, state.eyeHeight, state.z);
  return { state, update, position, collidesWithWorld };
}