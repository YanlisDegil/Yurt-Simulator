import * as THREE from "three";
import { CONFIG } from "../config.js?v=20261229-audit-5";
import { doorBlocksPosition } from "../interaction/doors.js?v=20261229-audit-5";

function surfaceHeight(surface, z) {
  if (surface.kind === "ramp") {
    const span = surface.zHigh - surface.zLow;
    const t = span > 0 ? THREE.MathUtils.clamp((surface.zHigh - z) / span, 0, 1) : 0;
    return THREE.MathUtils.lerp(surface.yHigh, surface.yLow, t);
  }
  return surface.elevation;
}

export function createPlayer(camera, colliders, doors, walkableSurfaces = []) {
  const state = {
    x: 0,
    y: 0,
    z: 8.2,
    yaw: 0,
    pitch: 0,
    radius: CONFIG.player.radius,
    height: CONFIG.player.height,
    eyeHeight: CONFIG.player.eyeHeight,
    speed: CONFIG.player.speed,
    verticalVelocity: 0,
    grounded: true
  };

  const movement = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const reusablePoint = new THREE.Vector3();
  const worldMinX = -CONFIG.world.corridorWidth / 2 - CONFIG.world.roomWidth - 0.5;
  const worldMaxX = CONFIG.world.corridorWidth / 2 + CONFIG.world.roomWidth + 0.5;
  const worldMinZ = CONFIG.world.corridorStartZ - CONFIG.world.stairRun - 0.7;
  const worldMaxZ = CONFIG.world.corridorEndZ + 0.5;

  function collidesAt(x, y, z) {
    if (x < worldMinX || x > worldMaxX || z < worldMinZ || z > worldMaxZ) return true;

    const feet = y + 0.08;
    const head = y + state.height;
    for (const bounds of colliders) {
      if (bounds.maxY <= feet || bounds.minY >= head) continue;
      const nearestX = Math.max(bounds.minX, Math.min(x, bounds.maxX));
      const nearestZ = Math.max(bounds.minZ, Math.min(z, bounds.maxZ));
      const dx = x - nearestX;
      const dz = z - nearestZ;
      if (dx * dx + dz * dz < state.radius * state.radius) return true;
    }

    for (const door of doors) {
      if (doorBlocksPosition(door, x, z, state.radius, y, state.height)) return true;
    }
    return false;
  }

  function surfaceAt(x, z, feetY, allowStepUp = true) {
    let best = null;
    let bestDistance = Infinity;
    for (const surface of walkableSurfaces) {
      if (x < surface.minX || x > surface.maxX || z < surface.minZ || z > surface.maxZ) continue;
      const height = surfaceHeight(surface, z);
      const delta = height - feetY;
      const maxUp = allowStepUp && surface.kind === "ramp" ? CONFIG.player.maxStepUp : 0.035;
      if (delta > maxUp || delta < -CONFIG.player.maxStepDown) continue;
      const distance = Math.abs(delta);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { surface, height };
      }
    }
    return best;
  }

  function landingSurface(x, z, fromY, toY) {
    let best = null;
    for (const surface of walkableSurfaces) {
      if (x < surface.minX || x > surface.maxX || z < surface.minZ || z > surface.maxZ) continue;
      const height = surfaceHeight(surface, z);
      if (height <= fromY + 0.02 && height >= toY - 0.02 && (!best || height > best.height)) {
        best = { surface, height };
      }
    }
    return best;
  }

  function move(dx, dz) {
    const distance = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(distance / 0.045));
    const stepX = dx / steps;
    const stepZ = dz / steps;

    for (let i = 0; i < steps; i += 1) {
      const nextX = state.x + stepX;
      const nextZ = state.z + stepZ;
      if (collidesAt(nextX, state.y, state.z)) continue;
      if (collidesAt(state.x, state.y, nextZ)) continue;

      state.x = nextX;
      state.z = nextZ;
      const support = surfaceAt(state.x, state.z, state.y, true);
      if (support) {
        state.y = support.height;
        state.verticalVelocity = 0;
        state.grounded = true;
      } else {
        state.grounded = false;
      }
    }
  }

  function update(input, dt) {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    state.yaw = input.yaw;
    state.pitch = input.pitch;

    let forward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0) - (input.moveY || 0);
    let strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0) + (input.moveX || 0);
    const length = Math.hypot(strafe, forward);
    if (length > 1) {
      strafe /= length;
      forward /= length;
    }

    movement.set(strafe, 0, -forward);
    movement.applyAxisAngle(up, state.yaw);
    move(movement.x * state.speed * safeDt, movement.z * state.speed * safeDt);

    if (!state.grounded) {
      const previousY = state.y;
      state.verticalVelocity = Math.max(
        -CONFIG.player.terminalVelocity,
        state.verticalVelocity - CONFIG.player.gravity * safeDt
      );
      state.y += state.verticalVelocity * safeDt;
      const landing = landingSurface(state.x, state.z, previousY, state.y);
      if (landing) {
        state.y = landing.height;
        state.verticalVelocity = 0;
        state.grounded = true;
      }
    }

    camera.position.set(state.x, state.y + state.eyeHeight, state.z);
    camera.rotation.order = "YXZ";
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
  }

  function position() {
    reusablePoint.set(state.x, state.y, state.z);
    return reusablePoint;
  }

  camera.position.set(state.x, state.y + state.eyeHeight, state.z);
  camera.rotation.order = "YXZ";
  return { state, update, position, collidesWithWorld: (x, z, y = state.y) => collidesAt(x, y, z), surfaceAt };
}
