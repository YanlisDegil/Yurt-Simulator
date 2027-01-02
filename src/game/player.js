/**
 * OYUNCU — birinci şahıs, dikey kapsül fiziği.
 *
 * Kamera, kapsülün göz yüksekliğindedir (1.62 m). Ayak yüksekliği ayrı tutulur;
 * kat geçişleri bu sayede gerçek merdivenlerle olur (ışınlanma yok).
 */

import * as THREE from 'three';
import { clampPitch } from '../controls/look.js';
import { findSafeSpot, inspectStanding, recoverFromFall } from '../physics/safety.js';

export function createPlayer({ physics, config, camera }) {
  const body = config.PLAYER;
  const spawn = config.SPAWN;

  const state = {
    x: spawn.position[0],
    y: spawn.position[1],
    z: spawn.position[2],
    vy: 0,
    yaw: spawn.yaw,
    pitch: spawn.pitch,
    grounded: true,
    speed: 0,
    bob: 0,
    floorTag: ''
  };

  const velocity = { x: 0, z: 0 };
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  let lastGroundY = state.y;
  let lastSafe = { x: state.x, y: state.y, z: state.z };
  let safeCheckTimer = 0;
  const fell = { count: 0, last: null };

  function direction(source, out) {
    out.set(-Math.sin(source.yaw), 0, -Math.cos(source.yaw));
  }

  function update(dt, input) {
    const look = input.consumeLook();
    state.yaw -= look.x;
    // Ters çevirme girdi katmanında uygulanır; burada ikinci kez çevrilmez.
    state.pitch = clampPitch(state.pitch - look.y, body.pitchLimit);

    const wantForward = input.state.enabled ? input.state.forward : 0;
    const wantRight = input.state.enabled ? input.state.right : 0;
    const running = input.state.run;
    const targetSpeed = running ? body.runSpeed : body.walkSpeed;

    direction(state, forward);
    right.set(-forward.z, 0, forward.x);

    const desiredX = (forward.x * wantForward + right.x * wantRight) * targetSpeed;
    const desiredZ = (forward.z * wantForward + right.z * wantRight) * targetSpeed;
    const accel = state.grounded ? body.acceleration : body.airAcceleration;
    const blend = Math.min(1, accel * dt);
    velocity.x += (desiredX - velocity.x) * blend;
    velocity.z += (desiredZ - velocity.z) * blend;
    if (Math.abs(velocity.x) < 0.01) velocity.x = 0;
    if (Math.abs(velocity.z) < 0.01) velocity.z = 0;

    const dx = velocity.x * dt;
    const dz = velocity.z * dt;
    const moved = physics.moveHorizontal(state, dx, dz, body.radius, body.height, body.stepHeight);
    state.x = moved.x;
    state.y = moved.y;
    state.z = moved.z;

    if (input.state.jump && state.grounded) {
      state.vy = body.jumpSpeed;
      state.grounded = false;
    }
    input.state.jump = false;

    const vertical = physics.moveVertical(state, dt, body.gravity, body.jumpSpeed, body.radius, body.height);
    state.y = vertical.y;
    state.vy = vertical.vy;
    state.grounded = vertical.grounded;
    if (vertical.floor) state.floorTag = vertical.floor.tag;

    // ALAN 21: dünya dışına düşen oyuncu sessizce kaybolmaz; son güvenli noktaya
    // (yoksa doğuş noktasına) alınır ve sayaç artar — testte ve HUD'da izlenebilir.
    const recovered = recoverFromFall(physics, state, lastSafe, body.radius, body.height, {
      spawn: { x: spawn.position[0], y: spawn.position[1], z: spawn.position[2] }
    });
    if (recovered) {
      fell.count += 1;
      fell.last = { ...recovered, at: Date.now() };
      velocity.x = 0;
      velocity.z = 0;
      state.grounded = true;
      lastSafe = { x: state.x, y: state.y, z: state.z };
    }

    safeCheckTimer += dt;
    if (safeCheckTimer >= 0.25) {
      safeCheckTimer = 0;
      if (state.grounded && inspectStanding(physics, state, body.radius, body.height).safe) {
        lastSafe = { x: state.x, y: state.y, z: state.z };
      }
    }

    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
    state.speed = horizontalSpeed;
    if (state.grounded && horizontalSpeed > 0.4) {
      state.bob += horizontalSpeed * dt * 6.2;
    } else {
      state.bob += dt * 1.2;
    }
    const bobAmount = config.quality?.headBob === false ? 0 : body.bobAmplitude;
    const bob = Math.sin(state.bob) * bobAmount * Math.min(1, horizontalSpeed / body.walkSpeed);
    const sway = Math.cos(state.bob * 0.5) * bobAmount * 0.4 * Math.min(1, horizontalSpeed / body.walkSpeed);

    camera.position.set(state.x, state.y + body.eyeHeight + bob, state.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
    camera.rotation.z = sway * 0.4;

    return state;
  }

  function updateCamera() {
    camera.position.set(state.x, state.y + body.eyeHeight, state.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
  }

  function getForward(out = new THREE.Vector3()) {
    direction(state, out);
    out.y = Math.sin(state.pitch);
    return out.normalize();
  }

  function teleport(x, y, z, yaw = state.yaw, pitch = state.pitch) {
    state.x = x;
    state.y = y;
    state.z = z;
    state.vy = 0;
    velocity.x = 0;
    velocity.z = 0;
    state.yaw = yaw;
    state.pitch = clampPitch(pitch, body.pitchLimit);
    state.grounded = false;
    updateCamera();
  }

  function respawn() {
    teleport(spawn.position[0], spawn.position[1], spawn.position[2], spawn.yaw, spawn.pitch ?? 0);
  }

  /**
   * Düşme veya bozuk save sonrası güvenli doğuş: önce doğuş noktası, orası
   * kapalıysa çevredeki en yakın güvenli nokta, o da yoksa son güvenli konum.
   */
  function safeRespawn() {
    const bodyConfig = { radius: body.radius, height: body.height };
    const candidates = [
      { x: spawn.position[0], y: spawn.position[1], z: spawn.position[2] },
      lastSafe,
      { x: state.x, y: state.y, z: state.z }
    ];
    for (const candidate of candidates) {
      const spot = findSafeSpot(physics, candidate, bodyConfig.radius, bodyConfig.height);
      if (spot) {
        teleport(spot.x, spot.y, spot.z, spawn.yaw, spawn.pitch ?? 0);
        lastSafe = { x: spot.x, y: spot.y, z: spot.z };
        return spot;
      }
    }
    respawn();
    return { x: state.x, y: state.y, z: state.z, reason: 'dogus' };
  }

  updateCamera();

  return {
    state,
    update,
    updateCamera,
    getForward,
    teleport,
    respawn,
    safeRespawn,
    get falls() {
      return { count: fell.count, last: fell.last };
    },
    get position() {
      return { x: state.x, y: state.y, z: state.z };
    }
  };
}
