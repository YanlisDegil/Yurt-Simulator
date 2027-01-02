/**
 * ORTAM (IBL) — HDRI eşlenik küre haritası + PMREM.
 *
 * Neden ayrı modül: `createRenderer.js` bağlam/kalite işi yapar; ortam haritası
 * ise **varlık yükleme + PMREM ön filtresi + sahne durumu geri alma** sözleşmesi
 * taşır (YS-05-05: render target sızıntısı). Burada tutmak, sızıntı sözleşmesini
 * tek yerde test edilebilir kılıyor (tests/unit/environment.test.mjs).
 *
 * AKIŞ
 *   1. `models/hdri/sky.hdr` (CC0, Poly Haven) → `HDRLoader` → eşlenik küre doku.
 *   2. `PMREMGenerator.fromEquirectangular` → yansıma için ön filtrelenmiş küp.
 *   3. `scene.environment` + `scene.background` aynı PMREM dokusunu paylaşır
 *      (tek doku, tek dispose) ve `environmentRotation` güneşi sahne güneşiyle
 *      hizalar (bkz. `ENVIRONMENT.hdri.rotationDeg`).
 *   4. HDRI yüklenemez/parse edilemezse **prosedürel** `RoomEnvironment`'a düşer
 *      (kullanıcı kuralı: varlık yoksa oyun boş kalmaz). İkisi de olmazsa sahne
 *      yansımasız açılır (WEBGL-005).
 *
 * DİKKAT (flipY): `HDRLoader` `flipY: true`, `EXRLoader` `flipY: false` kullanır.
 * `public/models/hdri/sky.hdr` satırları bu yüzden **üst satır önce** yazıldı;
 * aksi hâlde gökyüzü baş aşağı gelir (docs/asset-pipeline.md §6e).
 */

import * as THREE from 'three';
import { ENVIRONMENT } from '../config.js';

const DEG2RAD = Math.PI / 180;

/** Sahne durumunun ortam tarafından ezilen alanları — dispose'da geri yazılır. */
const SCENE_KEYS = Object.freeze([
  'environment',
  'environmentIntensity',
  'environmentRotation',
  'background',
  'backgroundIntensity',
  'backgroundBlurriness',
  'backgroundRotation'
]);

function captureSceneState(scene) {
  const state = {};
  for (const key of SCENE_KEYS) {
    const value = scene[key];
    state[key] = value && typeof value.clone === 'function' ? value.clone() : value;
  }
  return state;
}

function restoreSceneState(scene, state) {
  if (!scene || !state) return;
  for (const key of SCENE_KEYS) {
    const value = state[key];
    scene[key] = value && typeof value.clone === 'function' ? value.clone() : value;
  }
}

/** `ENVIRONMENT.hdri.rotationDeg` → radyan (three Euler Y). */
export function hdriRotationRadians(hdri = ENVIRONMENT.hdri) {
  return (hdri.rotationDeg ?? 0) * DEG2RAD;
}

/**
 * HDRI dosyasını eşlenik küre dokusu olarak yükler.
 * `createLoader` test için enjekte edilebilir (Node'da GL yok, doku yüklemesi sahte).
 */
export async function loadHdriTexture({ url = ENVIRONMENT.hdri.url, createLoader } = {}) {
  const loader = createLoader
    ? await createLoader()
    : new (await import('three/addons/loaders/HDRLoader.js')).HDRLoader();
  const texture = await loader.loadAsync(url);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  return texture;
}

/**
 * Eşlenik küre dokusundan PMREM üretir. Üretim sırasında kaynak doku elden
 * çıkarılmaz (çağıran dispose eder); PMREM üreticisi her hâlükârda kapatılır.
 * @returns {THREE.WebGLRenderTarget}
 */
export function pmremFromEquirect(renderer, texture, { createPmrem } = {}) {
  const pmrem = createPmrem ? createPmrem(renderer) : new THREE.PMREMGenerator(renderer);
  try {
    // Not: `fromEquirectangular(doku, renderTarget)` — sigma parametresi YOK
    // (yalnız `fromScene` alır). Yanlış imza sessizce render target sanılır.
    return pmrem.fromEquirectangular(texture);
  } finally {
    pmrem.dispose?.();
  }
}

/** PMREM dokusunu sahneye bağlar: ortam + arka plan + güneş hizası. */
function applyEnvironment(scene, texture, config) {
  const rotation = new THREE.Euler(0, hdriRotationRadians(config), 0);
  scene.environment = texture;
  scene.environmentIntensity = config.intensity;
  scene.environmentRotation = rotation.clone();
  scene.background = texture;
  scene.backgroundIntensity = config.backgroundIntensity;
  scene.backgroundBlurriness = config.backgroundBlurriness;
  scene.backgroundRotation = rotation.clone();
}

/**
 * HDRI yolunu dener. Hata fırlatır (üst katman prosedürel yedeğe düşer).
 * @returns {Promise<{source:'hdri', texture:THREE.Texture, target:THREE.WebGLRenderTarget, previous:object, url:string}>}
 */
export async function createHdriEnvironment(renderer, scene, deps = {}) {
  const config = { ...ENVIRONMENT.hdri, ...(deps.hdri || {}) };
  const previous = captureSceneState(scene);
  const source = await (deps.loadTexture ?? loadHdriTexture)({ url: config.url });
  let target;
  try {
    target = pmremFromEquirect(renderer, source, deps);
  } finally {
    // Kaynak eşlenik küre doku PMREM'e kopyalandı; bellekte tutmanın anlamı yok.
    source.dispose?.();
  }
  applyEnvironment(scene, target.texture, config);
  return { source: 'hdri', url: config.url, texture: target.texture, target, previous };
}

/**
 * Yedek yol: prosedürel oda ortamı (varlık yoksa görünüm bozulmasın).
 * @returns {Promise<{source:'procedural', texture:THREE.Texture, target:THREE.WebGLRenderTarget, previous:object}>}
 */
export async function createProceduralEnvironment(renderer, scene, deps = {}) {
  const previous = captureSceneState(scene);
  const room = deps.createRoom
    ? await deps.createRoom()
    : new (await import('three/addons/environments/RoomEnvironment.js')).RoomEnvironment();
  let target;
  try {
    const pmrem = deps.createPmrem ? deps.createPmrem(renderer) : new THREE.PMREMGenerator(renderer);
    try {
      target = pmrem.fromScene(room, ENVIRONMENT.proceduralSigma);
    } finally {
      pmrem.dispose?.();
    }
  } finally {
    room.dispose?.();
  }
  scene.environment = target.texture;
  scene.environmentIntensity = ENVIRONMENT.proceduralIntensity;
  return { source: 'procedural', texture: target.texture, target, previous };
}

/**
 * Sahne ortamını kurar; **asla hata fırlatmaz**.
 * HDRI → prosedürel → yansımasız sırasıyla dener.
 * @returns {Promise<null | {source:'hdri'|'procedural', texture:THREE.Texture, target:THREE.WebGLRenderTarget, previous:object}>}
 */
export async function buildEnvironment(renderer, scene, deps = {}) {
  try {
    return await createHdriEnvironment(renderer, scene, deps);
  } catch (error) {
    console.warn('HDRI ortam haritası yüklenemedi, prosedürel ortama düşülüyor:', error);
  }
  try {
    return await createProceduralEnvironment(renderer, scene, deps);
  } catch (error) {
    console.warn('Ortam haritası oluşturulamadı, yansımasız devam ediliyor:', error);
    scene.environment = null;
    return null;
  }
}

/**
 * Ortamı bırakır: PMREM hedefi + dokusu dispose edilir, sahne alanları
 * kurulumdan önceki hâline döner (arka plan rengi dâhil).
 */
export function disposeEnvironment(environment, scene) {
  if (environment) {
    environment.target?.dispose?.();
    environment.texture?.dispose?.();
    environment.sourceTexture?.dispose?.();
  }
  if (scene) {
    if (environment?.previous) restoreSceneState(scene, environment.previous);
    else scene.environment = null;
  }
}
