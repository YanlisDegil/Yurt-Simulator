/**
 * UYGULAMA — açılış, oyun döngüsü, kalite yönetimi ve modüllerin bağlanması.
 *
 * Akış: veri (building.js) → plan (plan.js) → montaj (assemble.js) →
 *       sahne (scene.js) + fizik (collision.js) + kapılar (doors.js) → oyuncu.
 */

import * as THREE from 'three';
import {
  VERSION,
  CACHE_TAG,
  BUILDING,
  CAMERA,
  AUTO_QUALITY,
  PLAYER,
  SPAWN,
  STORAGE_KEYS,
  qualityProfile
} from '../config.js';
import { buildPlan } from '../world/plan.js';
import { assembleWorld } from '../world/assemble.js';
import { createLocator } from '../world/locate.js';
import { createPhysicsWorld } from '../physics/collision.js';
import { createMaterials } from '../render/materials.js';
import { buildScene } from '../render/scene.js';
import { createRenderer, applyEnvironment } from '../render/createRenderer.js';
import { createDoors } from '../interaction/doors.js';
import { createPlayer } from '../game/player.js';
import { createInput } from '../controls/input.js';
import { createHud } from '../ui/hud.js';
import { createMapOverlay } from '../ui/map.js';

const canvas = document.getElementById('scene');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const menu = document.getElementById('menu');
const startButton = document.getElementById('start-button');
const qualitySelect = document.getElementById('quality-select');
const versionEl = document.getElementById('build-version');

const hud = createHud();

const settings = loadSettings();
let qualityMode = settings.quality || 'auto';
let activeProfile = resolveProfile();
let mount = null;
let input = null;
let map = null;
let running = false;
let lastTime = 0;
let frameSamples = [];
let lastQualityChange = 0;
let qualityChanges = 0;
let debugVisible = false;
let elapsed = 0;

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ quality: qualityMode }));
  } catch {
    /* özel mod / kota — sessizce yoksay */
  }
}

function resolveProfile() {
  if (qualityMode !== 'auto') return qualityProfile(qualityMode);
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const base = qualityProfile(AUTO_QUALITY.startProfile);
  if (coarse) return qualityProfile(cores >= 6 ? 'medium' : 'low');
  return base;
}

function describeProfile(profile) {
  return {
    ...profile,
    shadowSize: profile.shadowMapSize,
    lightPool: profile.pointLights,
    ambient: profile.id === 'low' ? 1.35 : 1.15,
    lightScale: profile.id === 'low' ? 1.2 : 1,
    textureSize: profile.id === 'low' ? 128 : profile.id === 'medium' ? 256 : 512,
    headBob: profile.id !== 'low'
  };
}

function setLoading(text) {
  if (loadingText) loadingText.textContent = text;
}

function fail(error) {
  console.error(error);
  if (loadingText) loadingText.textContent = `Açılış hatası: ${error.message}`;
  loading?.classList.add('is-error');
}

async function boot() {
  try {
    setLoading('Plan derleniyor…');
    const plan = buildPlan();
    const locator = createLocator(plan);

    setLoading('Dünya kuruluyor…');
    const world = assembleWorld(plan);

    const profile = describeProfile(activeProfile);
    const rendererApi = createRenderer({ canvas, profile });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfd8e3);

    const materials = createMaterials({ textureSize: profile.textureSize, anisotropy: profile.anisotropy });
    const sceneApi = buildScene(world, { materials, quality: profile, scene });
    const environment = await applyEnvironment(rendererApi.renderer, scene, profile.environment);

    const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
    const doors = createDoors({ plan, scene, materials, physics });

    const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
    const player = createPlayer({
      physics,
      config: { PLAYER, SPAWN, quality: { headBob: profile.headBob } },
      camera
    });

    map = createMapOverlay({ plan, locator });

    mount = {
      plan,
      locator,
      world,
      physics,
      doors,
      player,
      camera,
      scene,
      sceneApi,
      materials,
      rendererApi,
      environment
    };

    if (versionEl) versionEl.textContent = `${VERSION} · ${CACHE_TAG}`;
    if (qualitySelect) qualitySelect.value = qualityMode;

    setLoading('Hazır');
    loading?.classList.add('is-hidden');
    requestAnimationFrame(loop);
  } catch (error) {
    fail(error);
  }
}

function ensureInput() {
  if (input || !mount) return;
  input = createInput({ dom: canvas, options: { sensitivity: 0.0022, touchSensitivity: 1.25 } });
  input.on('interact', () => interact());
  input.on('map', () => toggleMap());
  input.on('debug', () => {
    debugVisible = !debugVisible;
    hud.setDebug(debugVisible, '');
  });
  input.on('quality', () => cycleQuality());
  input.on('respawn', () => {
    mount.player.respawn();
    hud.toast('Başlangıç noktasına dönüldü');
  });
  input.on('escape', () => {
    if (map?.isOpen) {
      toggleMap();
      return;
    }
    if (running) pause('Duraklatıldı');
  });
  input.on('lockchange', (locked) => {
    if (!locked && running && !map?.isOpen) pause('Fare kilidi kapandı');
  });
  input.on('lockrefused', (message) => hud.toast(message, 4));
}

function interact() {
  if (!mount || !running) return;
  if (map?.isOpen) return;
  const { doors, player } = mount;
  const forward = player.getForward(new THREE.Vector3());
  const door = doors.pick(player.position, forward);
  if (!door) {
    hud.toast('Yakında etkileşim yok');
    return;
  }
  const closing = door.target > 0.5;
  const ok = doors.toggle(door.id, player.position);
  if (!ok) {
    hud.toast('Kapı açılamadı: geçiş yolu kapalı');
    return;
  }
  hud.toast(closing ? `${door.label || 'Kapı'} kapatılıyor` : `${door.label || 'Kapı'} açılıyor`);
}

function toggleMap() {
  if (!map) return;
  if (map.isOpen) {
    map.close();
    if (running) {
      input?.setEnabled(true);
      input?.requestPointerLock();
    }
  } else {
    map.open();
    input?.releasePointer();
    input?.setEnabled(false);
  }
}

function cycleQuality() {
  const order = ['auto', 'low', 'medium', 'high'];
  const next = order[(order.indexOf(qualityMode) + 1) % order.length];
  applyQuality(next);
  hud.toast(`Kalite: ${next === 'auto' ? 'Otomatik' : qualityProfile(next).label}`);
}

function applyQuality(mode) {
  qualityMode = mode;
  saveSettings();
  if (qualitySelect) qualitySelect.value = mode;
  activeProfile = resolveProfile();
  remount();
}

async function remount() {
  if (!mount) return;
  const previous = { x: mount.player.state.x, y: mount.player.state.y, z: mount.player.state.z, yaw: mount.player.state.yaw, pitch: mount.player.state.pitch };
  teardown(false);
  setLoading('Kalite uygulanıyor…');
  loading?.classList.remove('is-hidden');
  try {
    const plan = buildPlan();
    const world = assembleWorld(plan);
    const profile = describeProfile(activeProfile);
    const rendererApi = createRenderer({ canvas, profile });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfd8e3);
    const materials = createMaterials({ textureSize: profile.textureSize, anisotropy: profile.anisotropy });
    const sceneApi = buildScene(world, { materials, quality: profile, scene });
    const environment = await applyEnvironment(rendererApi.renderer, scene, profile.environment);
    const physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
    const doors = createDoors({ plan, scene, materials, physics });
    const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
    const player = createPlayer({
      physics,
      config: { PLAYER, SPAWN, quality: { headBob: profile.headBob } },
      camera
    });
    player.teleport(previous.x, previous.y, previous.z, previous.yaw, previous.pitch);
    mount = { plan, locator: createLocator(plan), world, physics, doors, player, camera, scene, sceneApi, materials, rendererApi, environment };
    if (!map) map = createMapOverlay({ plan, locator: mount.locator });
    loading?.classList.add('is-hidden');
  } catch (error) {
    fail(error);
  }
}

function teardown(removeInput = true) {
  if (!mount) return;
  mount.sceneApi.dispose();
  // Aynı canvas üzerinde yeni bağlam kurulabilmesi için bağlamı zorla bırak.
  mount.rendererApi.renderer.forceContextLoss?.();
  mount.doors.dispose();
  mount.materials.dispose();
  mount.environment?.dispose?.();
  mount.rendererApi.dispose();
  map?.dispose?.();
  mount = null;
  if (removeInput) {
    input?.dispose();
    input = null;
  }
}

function startGame() {
  if (!mount) return;
  running = true;
  menu?.classList.remove('is-open');
  menu?.setAttribute('aria-hidden', 'true');
  ensureInput();
  input?.setEnabled(true);
  if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) input?.requestPointerLock();
  hud.toast('Hoş geldin — gezmek için sol joystick / WASD', 3.4);
}

function pause(reason) {
  running = false;
  menu?.classList.add('is-open');
  menu?.setAttribute('aria-hidden', 'false');
  input?.releasePointer();
  input?.setEnabled(false);
  const title = document.getElementById('menu-title');
  if (title && reason) title.textContent = reason;
}

function resume() {
  ensureInput();
  running = true;
  menu?.classList.remove('is-open');
  menu?.setAttribute('aria-hidden', 'true');
  input?.setEnabled(true);
  if (!input.state.isTouch) input?.requestPointerLock();
}

function loop(now) {
  requestAnimationFrame(loop);
  if (!mount) return;
  const rawDelta = lastTime ? (now - lastTime) / 1000 : 0.016;
  lastTime = now;
  const dt = Math.min(Math.max(rawDelta, 0.0005), 0.05);
  elapsed += dt;

  if (running && input) {
    input.readKeys();
    mount.player.update(dt, input);
    mount.doors.update(dt, mount.player.position);
    mount.sceneApi.updateLights(mount.player.position);
    const located = mount.locator.locate(mount.player.state.x, mount.player.state.y, mount.player.state.z);
    hud.setLocation(located.floorLabel, located.roomName);
    const forward = mount.player.getForward(new THREE.Vector3());
    const door = mount.doors.pick(mount.player.position, forward);
    hud.setHint(door ? `${door.target > 0.5 ? 'E — Kapat' : 'E — Aç'} · ${door.label || 'Kapı'}` : '');
    map?.update(mount.player.state, mount.player.state.yaw);
  } else {
    hud.setHint('');
  }

  mount.rendererApi.render(mount.scene, mount.camera);

  if (rawDelta > 0) {
    frameSamples.push(rawDelta * 1000);
    if (frameSamples.length > 90) frameSamples.shift();
  }
  if (frameSamples.length > 30) {
    const average = frameSamples.reduce((a, b) => a + b, 0) / frameSamples.length;
    hud.setFps(1000 / average);
    if (debugVisible) {
      const info = mount.rendererApi.info;
      hud.setDebug(
        true,
        `FPS ${(1000 / average).toFixed(0)} · çizim ${info.drawCalls} · üçgen ${(info.triangles / 1000).toFixed(1)}k\n` +
          `konum ${mount.player.state.x.toFixed(1)}, ${mount.player.state.y.toFixed(1)}, ${mount.player.state.z.toFixed(1)}\n` +
          `kat ${mount.locator.floorAtHeight(mount.player.state.y + 0.4)?.id || '—'} · parça ${mount.world.stats.totalParts} · kalite ${activeProfile.id}`
      );
    }
    if (qualityMode === 'auto') autoQuality(average);
  }
}

function autoQuality(averageMs) {
  if (!mount || elapsed - lastQualityChange < AUTO_QUALITY.minChangeInterval) return;
  const order = ['low', 'medium', 'high'];
  const index = order.indexOf(activeProfile.id);
  if (averageMs > AUTO_QUALITY.downshiftFrameMs && index > 0) {
    lastQualityChange = elapsed;
    activeProfile = qualityProfile(order[index - 1]);
    hud.toast('Performans için kalite düşürüldü');
    remount();
  } else if (averageMs < AUTO_QUALITY.upshiftFrameMs && index < order.length - 1 && qualityChanges < 2) {
    lastQualityChange = elapsed;
    qualityChanges += 1;
    activeProfile = qualityProfile(order[index + 1]);
    remount();
  }
}

startButton?.addEventListener('click', () => {
  if (running) resume();
  else startGame();
});
qualitySelect?.addEventListener('change', () => applyQuality(qualitySelect.value));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) pause('Duraklatıldı');
});

window.addEventListener('error', (event) => {
  if (event.error) console.error(event.error);
});

boot().then(() => {
  if (!menu?.classList.contains('is-open')) menu?.classList.add('is-open');
  if (mount) {
    ensureInput();
    // Menü açıkken oyun tuşları kamerayı/oyunu oynatmaz (DESK-002).
    input?.setEnabled(false);
  }
});
