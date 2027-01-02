/**
 * UYGULAMA — açılış, oyun döngüsü, kalite yönetimi ve modüllerin bağlanması.
 *
 * YAŞAM DÖNGÜSÜ SÖZLEŞMESİ (Denetim 05 / YS-05-01…07):
 *   • WebGLRenderer uygulama ömrü boyunca TEK'tir. Kalite değişimi renderer'ı
 *     yeniden kurmaz, `forceContextLoss()` çağrılmaz → "null.precision" hatası
 *     yapısal olarak imkânsız hâle gelir.
 *   • Profil değişimi: yeni materyal + sahne ışıkları + kapı görselleri HAZIRLANIR,
 *     başarılıysa eskisi bırakılır (YS-05-06). Hata olursa mevcut sahne korunur.
 *   • Oyuncu, dünya, fizik ve kamera profilden bağımsızdır; yeniden kurulmaz →
 *     konum/yön/kapı durumu kendiliğinden korunur.
 *   • Menüde/sekme gizliyken render yok, kalite ölçümü yok (YS-05-03).
 *   • Bağlam kaybı yalnız cihaz/tarayıcı kaynaklıdır; lost/restored ile yönetilir.
 *   • Telefonda yatay zorunlu: tam ekran + orientation lock, desteklenmezse
 *     "telefonu yatay çevir" kapısı (kart 209/219).
 */

import * as THREE from 'three';
import {
  VERSION,
  CACHE_TAG,
  CAMERA,
  AUTO_QUALITY,
  ORIENTATION,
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
import { createAssetLibrary } from '../render/assets.js';
import { createRenderer, createEnvironment, disposeEnvironment } from '../render/createRenderer.js';
import { gradeAt } from '../render/color-grade.js';
import { bakeAmbientOcclusion, AO_SAMPLES } from '../render/ao-bake.js';
import { createParticleSystem } from '../render/particles.js';
import { createLifecycle, LIFECYCLE_STATES } from '../render/lifecycle.js';
import { createQualityController } from '../game/quality-controller.js';
import { normalizeSettings } from '../game/settings.js';
import { createOrientationGate, ORIENTATION_STATES } from '../platform/orientation.js';
import { createDoors } from '../interaction/doors.js';
import { createPlayer } from '../game/player.js';
import { createInput } from '../controls/input.js';
import { createHud } from '../ui/hud.js';
import { createMapOverlay } from '../ui/map.js';
import { shouldPauseOnUnlock } from '../controls/look.js';
import { createDialogueUi } from '../ui/dialogue.js';
import { createGameClock } from '../game/clock.js';
import { createNpcSystem } from '../game/npc-system.js';
import { createNpcVisuals } from '../render/npc-render.js';
import { resolveDialogueNode, npcById, NPC_IDS } from '../world/npc-spec.js';
import { createQuestSystem } from '../game/quests.js';
import { createJournal } from '../ui/journal.js';
import { createShop } from '../ui/shop.js';
import {
  advanceDay,
  canAfford,
  changeTrust,
  createGameState,
  flagOf,
  loadState,
  saveState,
  setFlag
} from '../game/state.js';
import { buy as buyFn, priceFor, sell } from '../game/trade.js';

let canvas = document.getElementById('scene');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const loadingRetry = document.getElementById('loading-retry');
const retryButton = document.getElementById('retry-button');
const safeButton = document.getElementById('safe-button');
const menu = document.getElementById('menu');
const startButton = document.getElementById('start-button');
const qualitySelect = document.getElementById('quality-select');
const versionEl = document.getElementById('build-version');
const rotateGate = document.getElementById('rotate-gate');
const rotateButton = document.getElementById('rotate-button');
const mouseRange = document.getElementById('set-mouse');
const touchRange = document.getElementById('set-touch');
const fovRange = document.getElementById('set-fov');
const invertToggle = document.getElementById('set-invert');
const mouseOut = document.getElementById('out-mouse');
const touchOut = document.getElementById('out-touch');
const fovOut = document.getElementById('out-fov');

const hud = createHud();
const lifecycle = createLifecycle();

const userSettings = normalizeSettings(loadSettings());
let qualityMode = userSettings.quality;
let qualityBusy = false;

const quality = createQualityController({ start: resolveStartProfileId() });

let rendererApi = null;
let scene = null;
let materials = null;
let sceneApi = null;
let doors = null;
let environment = null;
let aoStats = null;
let particles = null;

let plan = null;
let locator = null;
let world = null;
let physics = null;
let player = null;
let camera = null;
let map = null;
let input = null;
let clock = null;
let npcs = null;
let npcVisuals = null;
let dialogue = null;
let shadowTimer = 0;

// r20 · Aşama 2 — ortak oyun durumu, görev sistemi ve günlük arayüzü.
let gameState = null;
let quests = null;
let journal = null;
let shop = null;
let currentRoomId = null;
let saveTimer = 0;
let lastClockMinutes = null;

let modelReady = false;
let running = false;
let pausedByOrientation = false;
let needsRender = true;
let lastTime = 0;
let fpsSamples = 0;
let fpsAverage = 0;
let debugVisible = false;
// r24 — HUD/debug için son uygulanan derecelendirme preseti.
let gradeLabel = 'gunduz';

const gate = createOrientationGate({
  coarsePointer: isCoarsePointer(),
  onChange: (next) => handleOrientationChange(next)
});

// ---------------------------------------------------------------- yardımcılar

function isCoarsePointer() {
  return Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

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
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ ...userSettings, quality: qualityMode }));
  } catch {
    /* özel mod / kota — sessizce yoksay */
  }
}

/** Ayarları giriş katmanına ve kameraya uygular (değerler anında etkili). */
function applyUserSettings() {
  input?.setSensitivity?.(0.0022 * userSettings.mouseSensitivity, userSettings.touchSensitivity);
  input?.setInvertY?.(userSettings.invertY);
  if (camera) {
    camera.fov = userSettings.fov;
    camera.updateProjectionMatrix();
  }
  syncSettingsUi();
}

function syncSettingsUi() {
  if (mouseRange) {
    mouseRange.value = String(userSettings.mouseSensitivity);
    if (mouseOut) mouseOut.textContent = `${userSettings.mouseSensitivity.toFixed(2)}×`;
  }
  if (touchRange) {
    touchRange.value = String(userSettings.touchSensitivity);
    if (touchOut) touchOut.textContent = `${userSettings.touchSensitivity.toFixed(2)}×`;
  }
  if (fovRange) {
    fovRange.value = String(userSettings.fov);
    if (fovOut) fovOut.textContent = `${userSettings.fov}°`;
  }
  if (invertToggle) invertToggle.checked = userSettings.invertY;
}

function updateUserSetting(patch) {
  Object.assign(userSettings, normalizeSettings({ ...userSettings, ...patch }));
  applyUserSettings();
  saveSettings();
  needsRender = true;
}

function resolveStartProfileId() {
  if (qualityMode && qualityMode !== 'auto') return qualityMode;
  const cores = navigator.hardwareConcurrency || 4;
  if (isCoarsePointer()) return cores >= 6 ? 'medium' : 'low';
  return AUTO_QUALITY.startProfile;
}

function describeProfile(profile) {
  return {
    ...profile,
    shadowSize: profile.shadowMapSize,
    lightPool: profile.pointLights,
    ambient: profile.id === 'low' ? 0.8 : 0.55,
    lightScale: profile.id === 'low' ? 1.2 : 1,
    textureSize: profile.id === 'low' ? 128 : profile.id === 'medium' ? 256 : 512,
    headBob: profile.id !== 'low'
  };
}

function profileOf(id) {
  return describeProfile(qualityProfile(id));
}

function setLoading(text) {
  if (loadingText) loadingText.textContent = text;
}

function showLoading(text) {
  loading?.classList.remove('is-hidden');
  setLoading(text);
}

function hideLoading() {
  loading?.classList.remove('is-error');
  loading?.classList.add('is-hidden');
  if (loadingRetry) loadingRetry.hidden = true;
}

function fail(error) {
  console.error(error);
  running = false;
  lifecycle.to(LIFECYCLE_STATES.FAILED, error?.message);
  loading?.classList.remove('is-hidden');
  loading?.classList.add('is-error');
  setLoading(`Açılış hatası: ${error?.message || error}`);
  if (loadingRetry) loadingRetry.hidden = false;
}

// ------------------------------------------------------------------- açılış

/** CC0 varlık kütüphanesi (r16): bir kez yüklenir, sahne yeniden kurulsa da paylaşılır. */
let assets = null;

async function ensureAssets() {
  if (assets) return assets;
  const library = createAssetLibrary({
    onError: (id, error) => console.warn(`[varlık] ${id} yüklenemedi: ${error?.message || error}`)
  });
  await library.load();
  assets = library;
  return assets;
}

async function boot() {
  try {
    showLoading('GPU hazırlanıyor…');
    // r24 — renk derecelendirme: saat döngüsüne bağlı, varsayılan açık.
    rendererApi = createRenderer({
      canvas,
      profile: profileOf(quality.profileId),
      grade: { enabled: true, params: gradeAt(18 * 60 + 40).params }
    });
    attachContextEvents();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb9c7d4);

    setLoading('Plan derleniyor…');
    plan = buildPlan();
    locator = createLocator(plan);

    setLoading('Dünya kuruluyor…');
    world = assembleWorld(plan);

    // r19: ışın izlemeli ortam örtülmesi (AO) — açılışta BİR kez, kare maliyeti yok.
    // Profil değişiminde yeniden hesaplanmaz: `world` kalıcı, AO ona yazılır.
    setLoading('Işın izleme (AO) fırınlanıyor…');
    applyAmbientOcclusion(profileOf(quality.profileId));

    setLoading('Fizik hazırlanıyor…');
    physics = createPhysicsWorld({ colliders: world.colliders, walkables: world.walkables });
    camera = new THREE.PerspectiveCamera(userSettings.fov || CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
    player = createPlayer({
      physics,
      config: { PLAYER, SPAWN, quality: { headBob: profileOf(quality.profileId).headBob } },
      camera
    });

    setLoading('Varlıklar yükleniyor…');
    await ensureAssets();

    setLoading('Sahne kuruluyor…');
    const visuals = buildVisuals(profileOf(quality.profileId));
    materials = visuals.materials;
    sceneApi = visuals.sceneApi;
    doors = visuals.doors;

    environment = await createEnvironment(rendererApi.renderer, scene, profileOf(quality.profileId).environment);
    particles = createParticleSystem({ scene, plan, world, quality: profileOf(quality.profileId), THREE });
    map = createMapOverlay({ plan, locator });

    // --- NPC katmanı (Tur D): saat, davranış, çizim, diyalog --------------
    clock = createGameClock({ startMinutes: 18 * 60 + 40, scale: 1 });
    npcs = createNpcSystem({
      plan,
      // Kullanıcı geri bildirimi: NPC'ler masanın içinden geçiyordu. Çarpışma
      // dünyası bağlanmadan ne kaçınma ne de oturma noktası denetimi çalışır.
      physics,
      onDoorApproach: ({ doorId }) => {
        const door = doors?.state?.().find((entry) => entry.id === doorId);
        if (door && door.target < 0.5) {
          doors.toggle(doorId);
          rendererApi?.requestShadowUpdate?.();
        }
      }
    });
    npcVisuals = createNpcVisuals({ scene, materials, system: npcs, quality: profileOf(quality.profileId) });
    dialogue = createDialogueUi({
      root: document.getElementById('dialogue'),
      onOpen: () => {
        input?.setEnabled(false);
        input?.releasePointer();
        needsRender = true;
      },
      onClose: () => {
        npcs?.endTalk();
        if (running && !map?.isOpen) {
          input?.setEnabled(true);
          if (!isCoarsePointer()) input?.requestPointerLock();
        }
        needsRender = true;
      },
      onChoice: (choice) => handleDialogueChoice(choice)
    });

    // --- r20 · Aşama 2: ortak durum, görevler, günlük, kayıt ---------------
    setupGameSystems();

    ensureInput();
    input?.setEnabled(false);

    if (versionEl) versionEl.textContent = `${VERSION} · ${CACHE_TAG}`;
    if (qualitySelect) qualitySelect.value = qualityMode;
    syncSettingsUi();

    lifecycle.to(LIFECYCLE_STATES.READY);
    modelReady = true;
    needsRender = true;
    hideLoading();
    hud.toast('Hazır — menüden başlayın', 3);
    handleOrientationChange(gate.state);
    requestAnimationFrame(loop);
  } catch (error) {
    fail(error);
  }
}

/**
 * Profilden bağımsız olmayan görseller (materyal dokuları, ışıklar, kapı kanatları).
 * Hata olursa yarım kalan kaynaklar temizlenir; mevcut sahne bozulmaz.
 */
/**
 * AO fırınlaması: `world.parts[*].ao` ve `world.kitPlacements[*].ao` alanlarını
 * doldurur. Düşük profilde örnek sayısı 0 → tüm çarpanlar 1 (r18 görünümü).
 */
function applyAmbientOcclusion(profile) {
  const samples = AO_SAMPLES[profile.id] ?? AO_SAMPLES.medium;
  try {
    const baked = bakeAmbientOcclusion(world, { samples });
    for (let i = 0; i < world.parts.length; i += 1) world.parts[i].ao = baked.parts[i];
    const placements = world.kitPlacements || [];
    for (let i = 0; i < placements.length; i += 1) placements[i].ao = baked.kit[i];
    aoStats = baked.stats;
    if (samples > 0) {
      console.info(`[ao] ${baked.stats.parts} parça · ${baked.stats.kit} kit · ${baked.stats.samples} ışın · ${baked.stats.ms.toFixed(0)} ms`);
    }
  } catch (error) {
    // Yedek: AO olmadan devam (görünüm r18 ile aynı).
    console.warn('AO fırınlanamadı, parlaklıklar korunuyor:', error);
    for (let i = 0; i < world.parts.length; i += 1) world.parts[i].ao = 1;
    for (const placement of world.kitPlacements || []) placement.ao = 1;
  }
}

function buildVisuals(profile) {
  const nextMaterials = createMaterials({ textureSize: profile.textureSize, anisotropy: profile.anisotropy });
  let nextSceneApi = null;
  let nextDoors = null;
  try {
    nextSceneApi = buildScene(world, { materials: nextMaterials, quality: profile, scene, assets });
    nextDoors = createDoors({ plan, scene, materials: nextMaterials, physics, assets });
    return { materials: nextMaterials, sceneApi: nextSceneApi, doors: nextDoors };
  } catch (error) {
    try {
      nextDoors?.dispose?.();
    } catch { /* kısmi temizlik */ }
    try {
      nextSceneApi?.dispose?.();
    } catch { /* kısmi temizlik */ }
    nextMaterials.dispose?.();
    throw error;
  }
}

/**
 * Yeni profili uygular: ÖNCE yeniyi kur, başarılıysa eskisini bırak (YS-05-06).
 * Renderer'a ve bağlama dokunulmaz.
 */
async function applyVisualProfile(profile) {
  const doorStates = doors?.state?.() ?? [];
  let built;
  try {
    built = buildVisuals(profile);
  } catch (error) {
    console.error('Kalite görselleri kurulamadı, mevcut görünüm korunuyor:', error);
    hud.toast('Kalite değiştirilemedi, mevcut ayar korundu', 4);
    return false;
  }

  try {
    doors?.dispose?.();
  } catch (error) {
    console.warn('Eski kapılar kapatılırken hata:', error);
  }
  try {
    sceneApi?.dispose?.();
  } catch (error) {
    console.warn('Eski sahne kapatılırken hata:', error);
  }
  particles?.dispose();
  particles = null;
  disposeEnvironment(environment, scene);
  environment = null;
  try {
    materials?.dispose?.();
  } catch (error) {
    console.warn('Eski materyaller kapatılırken hata:', error);
  }

  // NPC görselleri eski materyalleri kullanıyordu: yeniden kur (konum korunur).
  try {
    npcVisuals?.dispose?.();
  } catch (error) {
    console.warn('Eski NPC görselleri kapatılırken hata:', error);
  }
  npcVisuals = null;

  materials = built.materials;
  sceneApi = built.sceneApi;
  doors = built.doors;

  if (npcs) {
    try {
      npcVisuals = createNpcVisuals({ scene, materials, system: npcs, quality: profile });
    } catch (error) {
      console.error('NPC görselleri yeniden kurulamadı:', error);
    }
  }

  for (const state of doorStates) {
    if (state.open > 0.001) doors.setOpen(state.id, state.open);
  }

  rendererApi.applyProfile(profile);
  environment = await createEnvironment(rendererApi.renderer, scene, profile.environment);
  // Parçacık bütçesi profile bağlı: sistemi yeniden kur (eski nesneler dispose edilir).
  particles?.dispose();
  particles = createParticleSystem({ scene, plan, world, quality: profile, THREE });
  needsRender = true;
  return true;
}

async function switchProfile(profileId, { manual = false } = {}) {
  if (!modelReady || qualityBusy) return false;
  qualityBusy = true;
  try {
    const ok = await applyVisualProfile(profileOf(profileId));
    if (!ok) return false;
    if (manual) quality.setProfile(profileId, { manual: true });
    return true;
  } finally {
    qualityBusy = false;
  }
}

// ------------------------------------------------------------ bağlam olayları

function attachContextEvents() {
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);
}

function onContextLost(event) {
  // Tarayıcının bağlamı geri yükleme denemesine izin ver.
  event.preventDefault();
  lifecycle.to(LIFECYCLE_STATES.LOST, 'webglcontextlost');
  running = false;
  needsRender = false;
  showLoading('GPU bağlamı kayboldu — geri yükleniyor…');
  if (loadingRetry) loadingRetry.hidden = false;
  hud.toast('GPU bağlamı kayboldu, geri yükleniyor…', 6);
}

async function onContextRestored() {
  if (!lifecycle.to(LIFECYCLE_STATES.RESTORING, 'webglcontextrestored')) return;
  try {
    const profile = profileOf(quality.profileId);
    const doorStates = doors?.state?.() ?? [];
    doors?.dispose?.();
    sceneApi?.dispose?.();
    disposeEnvironment(environment, scene);
    environment = null;
    materials?.dispose?.();
    const visuals = buildVisuals(profile);
    materials = visuals.materials;
    sceneApi = visuals.sceneApi;
    doors = visuals.doors;
    for (const state of doorStates) if (state.open > 0.001) doors.setOpen(state.id, state.open);
    rendererApi.applyProfile(profile);
    environment = await createEnvironment(rendererApi.renderer, scene, profile.environment);
    lifecycle.to(LIFECYCLE_STATES.READY, 'context restored');
    modelReady = true;
    needsRender = true;
    hideLoading();
    hud.toast('GPU bağlamı geri yüklendi', 3);
  } catch (error) {
    fail(error);
  }
}

// ------------------------------------------------------------- yeniden deneme

function recreateCanvas() {
  const next = canvas.cloneNode(false);
  next.id = 'scene';
  canvas.replaceWith(next);
  input?.dispose();
  input = null;
  return next;
}

function resetRuntime() {
  running = false;
  modelReady = false;
  try {
    dialogue?.dispose?.();
  } catch { /* yoksay */ }
  try {
    npcVisuals?.dispose?.();
  } catch { /* yoksay */ }
  try {
    doors?.dispose?.();
  } catch { /* yoksay */ }
  try {
    sceneApi?.dispose?.();
  } catch { /* yoksay */ }
  particles?.dispose();
  particles = null;
  disposeEnvironment(environment, scene);
  try {
    materials?.dispose?.();
  } catch { /* yoksay */ }
  try {
    rendererApi?.dispose?.();
  } catch { /* yoksay */ }
  try {
    map?.dispose?.();
  } catch { /* yoksay */ }
  doors = null;
  npcVisuals = null;
  npcs = null;
  clock = null;
  dialogue = null;
  sceneApi = null;
  materials = null;
  environment = null;
  rendererApi = null;
  map = null;
  plan = null;
  locator = null;
  world = null;
  physics = null;
  player = null;
  camera = null;
  scene = null;
}

async function retryBoot({ safe = false } = {}) {
  if (safe) {
    qualityMode = 'low';
    saveSettings();
    quality.setProfile('low', { manual: true });
  }
  resetRuntime();
  canvas = recreateCanvas();
  lifecycle.to(LIFECYCLE_STATES.BOOTING, 'retry');
  hideLoading();
  await boot();
}

// ------------------------------------------------------------------- giriş

function ensureInput() {
  if (input || !modelReady) return;
  input = createInput({
    dom: canvas,
    options: {
      sensitivity: 0.0022 * userSettings.mouseSensitivity,
      touchSensitivity: 1.25 * userSettings.touchSensitivity,
      invertY: userSettings.invertY
    }
  });
  input.on('interact', () => interact());
  input.on('map', () => toggleMap());
  input.on('debug', () => {
    debugVisible = !debugVisible;
    hud.setDebug(debugVisible, '');
  });
  input.on('quality', () => cycleQuality());
  input.on('respawn', () => {
    player?.respawn();
    hud.toast('Başlangıç noktasına dönüldü');
    needsRender = true;
  });
  input.on('escape', () => {
    // Konuşma paneli açıkken ESC yalnızca konuşmayı kapatır (panel kendi
    // dinleyicisinde kapatır); oyun menüsü açılmaz.
    if (dialogue?.isOpen) return;
    if (map?.isOpen) return;
    if (running) pause('Duraklatıldı');
  });
  input.on('lockchange', (locked) => {
    // Konuşma/harita paneli fare kilidini bilerek bırakır; bu bir duraklama değildir.
    const shouldPause = shouldPauseOnUnlock({
      running,
      dialogueOpen: Boolean(dialogue?.isOpen),
      mapOpen: Boolean(map?.isOpen)
    });
    if (!locked && shouldPause) pause('Fare kilidi kapandı');
  });
  input.on('lockrefused', (message) => hud.toast(message, 4));
  applyUserSettings();
}

/* ------------------------------------------------ r20 · Aşama 2 sistemleri */

/**
 * Ortak oyun durumu (kayıttan veya yeni), görev sistemi ve günlük arayüzünü
 * kurar. Tek doğruluk kaynağı `gameState`'tir: para, envanter, ilişkiler ve
 * görevler orada yaşar; arayüz yalnız çizer.
 */
function setupGameSystems() {
  const storage = safeStorage();
  gameState = loadState(storage, { npcIds: NPC_IDS }) ?? createGameState({ npcIds: NPC_IDS });

  // NPC'lerin tanımlı başlangıç güveni (varsa) korunur; kayıt üstün gelir.
  quests = createQuestSystem({
    state: gameState,
    clockMinutes: () => clock?.minutes ?? 0,
    onChange: handleQuestChange
  });

  journal = createJournal({
    root: document.getElementById('journal'),
    offerRoot: document.getElementById('quest-offer'),
    quests,
    state: gameState,
    onAccept: (id) => {
      if (quests.accept(id)) {
        const definition = quests.definitionOf(id);
        hud.toast(`Görev kabul edildi: ${definition?.title ?? id}`, 3.2);
        scheduleSave();
      }
      needsRender = true;
    },
    onDecline: (id) => {
      quests.decline(id);
      hud.toast('Görev şimdilik reddedildi — yarın tekrar sorabilirsin', 3);
      scheduleSave();
      needsRender = true;
    },
    onOpen: () => {
      input?.setEnabled(false);
      input?.releasePointer();
      needsRender = true;
    },
    onClose: () => {
      if (running && !map?.isOpen && !dialogue?.isOpen) {
        input?.setEnabled(true);
        if (!isCoarsePointer()) input?.requestPointerLock();
      }
      needsRender = true;
    }
  });

  // r22 — Sefa'nın tezgâhı: pazarlık + alışveriş paneli.
  shop = createShop({
    root: document.getElementById('shop'),
    state: gameState,
    vendor: 'sefa',
    clockMinutes: () => clock?.minutes ?? 0,
    onBuy: (itemId, price) => purchaseFromVendor('sefa', [{ id: itemId, count: 1 }], { unit: price }),
    onSell: (itemId) => sellToVendor('sefa', itemId, 1),
    onOpen: () => {
      input?.setEnabled(false);
      input?.releasePointer();
      needsRender = true;
    },
    onClose: () => {
      if (running && !map?.isOpen && !dialogue?.isOpen && !journal?.isOpen) {
        input?.setEnabled(true);
        if (!isCoarsePointer()) input?.requestPointerLock();
      }
      needsRender = true;
    }
  });

  // Dokunmatik cihazda klavye yok: günlük ve çanta düğmeleri (mobil yatay).
  document.getElementById('journal-button')?.addEventListener('click', () => {
    if (dialogue?.isOpen) return;
    journal?.toggle('active');
    needsRender = true;
  });
  document.getElementById('bag-button')?.addEventListener('click', () => {
    if (dialogue?.isOpen) return;
    journal?.toggle('bag');
    needsRender = true;
  });

  updateWallet();
  window.addEventListener('beforeunload', saveGame);
}

function safeStorage() {
  try {
    // Erişim engelliyse (gizli mod) bellek içi yedek kullanılır: oyun çökmez.
    const probe = '__yurt_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    const memory = new Map();
    return {
      getItem: (key) => (memory.has(key) ? memory.get(key) : null),
      setItem: (key, value) => memory.set(key, String(value)),
      removeItem: (key) => memory.delete(key)
    };
  }
}

function saveGame() {
  if (!gameState) return;
  saveState(safeStorage(), gameState);
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveGame, 400);
}

/** Para ve aktif görev özetini HUD'a yazar. */
function updateWallet() {
  if (!gameState) return;
  const activeQuest = quests?.active?.()[0] ?? null;
  const label = activeQuest
    ? `${activeQuest.title} · ${activeQuest.step}/${activeQuest.total}`
    : 'Görev yok';
  hud.setWallet(gameState.money, label);
  journal?.refreshMoney?.();
}

/** Görev sistemi olayları → bildirim + kayıt + HUD. */
function handleQuestChange(change) {
  if (change.kind === 'progress') {
    for (const id of change.completed ?? []) {
      const definition = quests.definitionOf(id);
      const reward = definition?.rewards?.money ?? 0;
      hud.toast(
        reward > 0
          ? `Görev tamamlandı: ${definition?.title ?? id} · +${reward} ₺`
          : `Görev tamamlandı: ${definition?.title ?? id}`,
        3.6
      );
    }
    for (const entry of change.progressed ?? []) {
      if ((change.completed ?? []).includes(entry.id)) continue;
      const definition = quests.definitionOf(entry.id);
      hud.toast(`Görev güncellendi: ${definition?.title ?? entry.id} · ${entry.step}/${entry.total}`, 2.6);
    }
  }
  updateWallet();
  journal?.render?.();
  scheduleSave();
}

/** Diyalog düğümüne görev tekliflerini ekler (görev kendiliğinden başlamaz). */
function decorateNode(node, npcId) {
  if (!node || !quests) return node;
  const offers = quests.availableFor(npcId);
  if (!offers.length) return node;
  const choices = [...node.choices];
  let nextKey = choices.length + 1;
  for (const offer of offers.slice(0, 2)) {
    choices.push({
      index: choices.length,
      key: String(nextKey++),
      text: `Görev: ${offer.title}`,
      next: null,
      effect: null,
      quest: offer.id
    });
  }
  return { ...node, choices };
}

function startDialogue(npcId) {
  if (!npcs || !dialogue) return;
  npcs.beginTalk(npcId);
  const definition = npcById(npcId);
  const node = resolveDialogueNode(npcId, 'start', { clock: clock?.minutes ?? 0 });
  if (!node) return;

  // Konuşma bir olaydır: görev adımlarını ("X ile konuş") ilerletir ve günün
  // ilk konuşmasında güveni biraz artırır (görev kilitleri böyle açılır).
  if (gameState) {
    quests?.notify({ kind: 'talk', target: npcId });
    const talkFlag = `talked-${npcId}-${gameState.day}`;
    if (!flagOf(gameState, talkFlag)) {
      setFlag(gameState, talkFlag, true);
      changeTrust(gameState, npcId, 2);
      scheduleSave();
    }
    updateWallet();
  }

  dialogue.open(decorateNode(node, npcId), { role: `${definition?.role ?? ''} · ${clock?.text() ?? ''}` });
  needsRender = true;
}

function handleDialogueChoice(choice) {
  const npcId = npcs?.talking();
  if (!npcId) {
    dialogue?.close();
    return;
  }

  // Görev teklifi: konuşma görevi başlatmaz; teklif paneli açılır, oyuncu karar verir.
  if (choice.quest) {
    const offered = quests?.offer(choice.quest);
    dialogue?.close();
    if (offered) journal?.showOffer(choice.quest);
    needsRender = true;
    return;
  }

  if (choice.effect === 'shop') {
    dialogue?.close();
    openShop(npcId);
    needsRender = true;
    return;
  }
  if (choice.effect === 'buy') {
    purchaseFromVendor(npcId, [
      { id: 'simit', count: 1 },
      { id: 'cay', count: 1 }
    ]);
  }
  if (!choice.next) {
    dialogue?.close();
    return;
  }
  const node = resolveDialogueNode(npcId, choice.next, { clock: clock?.minutes ?? 0 });
  if (!node) {
    dialogue?.close();
    return;
  }
  dialogue.setNode({ ...node, role: node.role ?? `${npcById(npcId)?.role ?? ''} · ${clock?.text() ?? ''}` });
  needsRender = true;
}

/**
 * Satıcıdan alışveriş: fiyatlar ilişki + saat ile hesaplanır, para **kayıtlı
 * durumdan** düşer, eşya envantere girer. Para yetmezse hiçbir şey değişmez.
 */
function purchaseFromVendor(npcId, items, { unit = null } = {}) {
  if (!gameState) return { ok: false };
  const minutes = clock?.minutes ?? 0;
  const wants = items.map((item) => ({
    ...item,
    // `unit` verilirse (pazarlıkta anlaşılan fiyat) liste fiyatı yerine o kullanılır.
    unit: Number.isFinite(unit) ? unit : priceFor(item.id, { state: gameState, vendor: npcId, minutes })
  }));
  const total = wants.reduce((sum, entry) => sum + (entry.unit ?? 0) * entry.count, 0);

  if (!canAfford(gameState, total)) {
    hud.toast(`Paran yetmiyor — ${total} ₺ gerekiyor, elinde ${gameState.money} ₺`, 3.4);
    return { ok: false, reason: 'para' };
  }
  // Tek tek `buy` çağrısı: para, envanter ve ticaret istatistikleri tek yoldan güncellenir.
  for (const entry of wants) {
    const result = buyFn(gameState, { itemId: entry.id, vendor: npcId, price: entry.unit, count: entry.count });
    if (!result.ok) {
      hud.toast('Alışveriş tamamlanamadı', 2.8);
      return result;
    }
    quests?.notify({ kind: 'trade', target: entry.id });
    quests?.notify({ kind: 'item', target: entry.id });
  }
  hud.toast(`Alışveriş tamam — ${total} ₺ (kalan ${gameState.money} ₺)`, 3);
  updateWallet();
  journal?.render?.();
  scheduleSave();
  return { ok: true, total };
}

/** Envanterdeki bir eşyayı satıcıya satar (eşya çıkar, para girer). */
function sellToVendor(npcId, itemId, count = 1) {
  if (!gameState) return { ok: false };
  const result = sell(gameState, { itemId, vendor: npcId, count, minutes: clock?.minutes ?? 0 });
  if (result.ok) {
    quests?.notify({ kind: 'trade', target: itemId });
    hud.toast(`Satıldı: ${itemId} · +${result.price} ₺`, 2.6);
    updateWallet();
    journal?.render?.();
    scheduleSave();
  } else {
    hud.toast('Satılamadı: envanterde yok ya da satılamaz', 2.8);
  }
  return result;
}

/** Tezgâhı açar: diyalogdan ya da tezgâhın önünde E'ye basınca. */
function openShop(vendorId = 'sefa') {
  if (!shop || !gameState) return false;
  shop.open(vendorId);
  hud.toast('Tezgâh açık — pazarlık yapabilirsin', 2.6);
  needsRender = true;
  return true;
}

function interact() {
  if (!modelReady || !running || map?.isOpen) return;
  if (dialogue?.isOpen) return; // panel kendi 1–3/ESC tuşlarını yönetir
  if (journal?.isOpen) return; // günlük açıkken dünya etkileşimi kapalı
  if (shop?.isOpen) return; // tezgâh açıkken dünya etkileşimi kapalı
  const forward = player.getForward(new THREE.Vector3());

  // 1) NPC konuşması (2.4 m ve bakış yönü)
  const npc = npcs?.pick(player.position, forward);
  if (npc) {
    startDialogue(npc.id);
    return;
  }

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
  // Kapı/nesne etkileşimi görev adımı olabilir ("dolabı incele", "vanayı aç").
  if (gameState && locator) {
    const here = locator.locate(player.state.x, player.state.y, player.state.z);
    const hereRoomId = here.room?.id ?? null;
    quests?.notify({ kind: 'interact', target: hereRoomId, roomId: hereRoomId });
    currentRoomId = hereRoomId;
  }
  needsRender = true;
}

function toggleMap() {
  if (!map) return;
  if (map.isOpen) {
    map.close();
    if (running) {
      input?.setEnabled(true);
      if (!isCoarsePointer()) input?.requestPointerLock();
    }
  } else {
    map.open();
    input?.releasePointer();
    input?.setEnabled(false);
  }
  needsRender = true;
}

function cycleQuality() {
  const order = ['auto', 'low', 'medium', 'high'];
  const next = order[(order.indexOf(qualityMode) + 1) % order.length];
  applyQualitySelection(next);
}

async function applyQualitySelection(mode) {
  qualityMode = mode;
  userSettings.quality = mode;
  saveSettings();
  if (qualitySelect) qualitySelect.value = mode;
  const targetId = mode === 'auto' ? resolveStartProfileId() : mode;
  const ok = await switchProfile(targetId, { manual: true });
  if (mode === 'auto') quality.reset();
  hud.toast(`Kalite: ${mode === 'auto' ? 'Otomatik' : qualityProfile(targetId).label}${ok ? '' : ' (korundu)'}`);
}

// ------------------------------------------------------------------ yön kapısı

function handleOrientationChange(state) {
  const portrait = state === ORIENTATION_STATES.PORTRAIT;
  const show = ORIENTATION.requireLandscapeOnPhones && portrait;
  rotateGate?.classList.toggle('is-visible', show);
  rotateGate?.setAttribute('aria-hidden', show ? 'false' : 'true');
  if (show) {
    if (running) {
      pausedByOrientation = true;
      pause(ORIENTATION.gateTitle);
    }
    input?.setEnabled(false);
  } else {
    if (pausedByOrientation) {
      pausedByOrientation = false;
      resume();
    } else if (running) {
      input?.setEnabled(true);
    }
  }
  needsRender = true;
}

async function requestLandscape() {
  const result = await gate.requestLandscape();
  handleOrientationChange(gate.state);
  if (gate.isPortrait()) {
    hud.toast(result.error ? 'Yön kilidi desteklenmiyor — telefonu yatay çevirin' : ORIENTATION.gateMessage, 5);
  }
  return result;
}

// ------------------------------------------------------------------ oyun akışı

async function startGame() {
  if (!modelReady) return;
  if (ORIENTATION.requireLandscapeOnPhones && gate.isPortrait()) {
    await requestLandscape();
    if (gate.isPortrait()) return;
  }
  running = true;
  pausedByOrientation = false;
  menu?.classList.remove('is-open');
  menu?.setAttribute('aria-hidden', 'true');
  ensureInput();
  input?.setEnabled(true);
  quality.reset();
  if (!isCoarsePointer()) input?.requestPointerLock();
  hud.toast('Hoş geldin — gezmek için sol joystick / WASD', 3.4);
  needsRender = true;
}

function pause(reason) {
  running = false;
  input?.resetLook?.();
  if (dialogue?.isOpen) dialogue.close();
  menu?.classList.add('is-open');
  menu?.setAttribute('aria-hidden', 'false');
  input?.releasePointer();
  input?.setEnabled(false);
  const title = document.getElementById('menu-title');
  if (title && reason) title.textContent = reason;
  needsRender = true;
}

function resume() {
  ensureInput();
  running = true;
  input?.resetLook?.();
  menu?.classList.remove('is-open');
  menu?.setAttribute('aria-hidden', 'true');
  input?.setEnabled(true);
  if (!isCoarsePointer()) input?.requestPointerLock();
  needsRender = true;
}

// ------------------------------------------------------------------ döngü

function loop(now) {
  requestAnimationFrame(loop);
  if (!rendererApi || !scene || !camera) return;

  const rawDelta = lastTime ? now - lastTime : 16.7;
  lastTime = now;
  const dt = Math.min(Math.max(rawDelta / 1000, 0.0005), PLAYER.maxFrameTime);

  const visible = !document.hidden;
  const playable = running && visible && lifecycle.state === LIFECYCLE_STATES.READY && !gate.isPortrait();

  if (playable) {
    input.readKeys();
    player.update(dt, input);

    // --- NPC + saat (Tur D) -------------------------------------------
    clock?.tick(dt);
    npcs?.update(dt, { clockMinutes: clock?.minutes ?? 0, playerPosition: player.position });
    const npcFrame = npcVisuals?.update(dt, {
      talkId: npcs?.talking() ?? null,
      playerPosition: player.position
    });
    // NPC yürürken gölge haritası saniyede ~4 kez tazelenir (donmuş gölge + hareket).
    shadowTimer += dt;
    if (npcFrame?.anyWalking && shadowTimer > 0.25) {
      rendererApi.requestShadowUpdate();
      shadowTimer = 0;
    }
    hud.setClock(clock?.snapshot());
    // r24 — saat → renk derecelendirme (yumuşak geçişli presetler).
    if (clock) {
      const grade = gradeAt(clock.minutes);
      rendererApi.setGradeParams(grade.params);
      gradeLabel = grade.preset;
    }

    // Gölge haritası dondurulmuş (YS-05-12): yalnızca kapı hareket ettiğinde yenilenir.
    if (doors.update(dt, player.position) > 0) rendererApi.requestShadowUpdate();
    sceneApi.updateLights(player.position);
    // r19: parçacıklar (toz/buhar/kar) — bütçe 0 ise sistem boş, çağrı bedava.
    particles?.update(dt);

    const located = locator.locate(player.state.x, player.state.y, player.state.z);
    hud.setLocation(located.floorLabel, located.roomName);

    // --- r20 · Aşama 2: oda ziyareti, gün dönümü, cüzdan ---------------
    if (gameState) {
      const roomId = located.room?.id ?? null;
      if (roomId !== currentRoomId) {
        currentRoomId = roomId;
        if (roomId) quests?.notify({ kind: 'visit', target: roomId });
      }
      const minutesNow = clock?.minutes ?? 0;
      if (lastClockMinutes !== null && minutesNow < lastClockMinutes) {
        // Gece yarısı geçildi: günlük görevler tazelenir, kayıt düşülür.
        advanceDay(gameState, 1);
        scheduleSave();
        hud.toast(`Gün ${gameState.day} — yeni günlük görevler açıldı`, 3);
        journal?.render?.();
      }
      lastClockMinutes = minutesNow;
      updateWallet();
    }

    const forward = player.getForward(new THREE.Vector3());
    const nearNpc = dialogue?.isOpen ? null : npcs?.pick(player.position, forward);
    const door = nearNpc ? null : doors.pick(player.position, forward);
    if (nearNpc) {
      hud.setHint(`E — Konuş · ${nearNpc.name}`);
    } else {
      hud.setHint(door ? `${door.target > 0.5 ? 'E — Kapat' : 'E — Aç'} · ${door.label || 'Kapı'}` : '');
    }
    dialogue?.update(dt);
    map?.update(player.state, player.state.yaw);

    // Kalite ölçümü YALNIZ oyun aktifken (YS-05-03): menü/sekme gizli örnek toplamaz.
    if (qualityMode === 'auto') {
      const decision = quality.sample(rawDelta, { active: true });
      if (decision) {
        switchProfile(decision.profileId).then((ok) => {
          // Görseller kurulamadıysa denetleyiciyi eski profile geri al.
          if (!ok) quality.setProfile(decision.from);
        });
      }
    }

    needsRender = true;
  } else {
    quality.sample(rawDelta, { active: false });
    hud.setHint('');
  }

  // Menüde/duraklamada yalnızca değişiklik olduğunda tek kare çizilir (YS-05-03).
  if (needsRender) {
    rendererApi.render(scene, camera);
    needsRender = false;
  }

  if (playable) {
    fpsSamples += 1;
    fpsAverage = fpsAverage ? fpsAverage * 0.9 + rawDelta * 0.1 : rawDelta;
    if (fpsSamples % 15 === 0) {
      hud.setFps(1000 / Math.max(1, fpsAverage));
      if (debugVisible) {
        const info = rendererApi.info;
        const stats = quality.stats;
        hud.setDebug(
          true,
          `FPS ${(1000 / Math.max(1, fpsAverage)).toFixed(0)} · kare ${fpsAverage.toFixed(1)} ms · p95 ${stats.p95.toFixed(1)} ms\n` +
            `çizim ${info.drawCalls} · üçgen ${(info.triangles / 1000).toFixed(1)}k · program ${info.programs}\n` +
            `konum ${player.state.x.toFixed(1)}, ${player.state.y.toFixed(1)}, ${player.state.z.toFixed(1)}\n` +
            `kat ${locator.floorAtHeight(player.state.y + 0.4)?.id || '—'} · parça ${world.stats.totalParts} · kalite ${quality.profileId}\n` +
            `öbek ${sceneApi?.instancing?.buckets ?? 0} (${sceneApi?.instancing?.granularity ?? '—'})\n` +
            `AO ${aoStats ? `${aoStats.samples} ışın · ${aoStats.ms.toFixed(0)} ms` : '—'} · parçacık ${particles?.stats().total ?? 0}\n` +
            `renk ${gradeLabel}${rendererApi.grade?.enabled ? '' : ' (kapalı)'}`
        );
      }
    }
  }
}

// ------------------------------------------------------------------ olaylar

startButton?.addEventListener('click', () => {
  if (running) resume();
  else void startGame();
});
rotateButton?.addEventListener('click', () => {
  void requestLandscape();
});
qualitySelect?.addEventListener('change', () => {
  void applyQualitySelection(qualitySelect.value);
});
mouseRange?.addEventListener('input', () => {
  updateUserSetting({ mouseSensitivity: Number(mouseRange.value) });
});
touchRange?.addEventListener('input', () => {
  updateUserSetting({ touchSensitivity: Number(touchRange.value) });
});
fovRange?.addEventListener('input', () => {
  updateUserSetting({ fov: Number(fovRange.value) });
});
invertToggle?.addEventListener('change', () => {
  updateUserSetting({ invertY: invertToggle.checked });
});

retryButton?.addEventListener('click', () => {
  void retryBoot();
});
safeButton?.addEventListener('click', () => {
  void retryBoot({ safe: true });
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) pause('Duraklatıldı');
  needsRender = true;
});

window.addEventListener('error', (event) => {
  if (event.error) console.error(event.error);
});

gate.update();
boot();
