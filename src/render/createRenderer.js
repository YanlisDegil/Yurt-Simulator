/**
 * RENDERER — WebGL bağlamı, kalite profili ve yeniden boyutlandırma.
 *
 * YASAM DÖNGÜSÜ SÖZLEŞMESİ (YS-05-01/02/04/05):
 *   • Bağlamı biz kurar ve doğrularız; three'ye hazır bağlam verilir.
 *   • `dispose()` bağlamı ÖLDÜRMEZ (`forceContextLoss` yok). Aynı canvas üzerinde
 *     ikinci bir renderer kurulmaz; uygulama ömrü boyunca tek renderer yaşar.
 *   • Profil değişimi runtime ayarlarıdır: piksel oranı, gölge aç/kapa, gölge boyutu.
 *     Antialias bağlam kurulurken sabitlenir (belgelenmiş sınır).
 *   • `resize` dinleyicisi dispose'da kaldırılır (sızıntı yok).
 *   • Bağlam kaybı üst katmanda (main.js) `webglcontextlost/restored` ile yönetilir;
 *     burada `isContextLost()` ve `assertHealthyContext()` ile teşhis edilir.
 */

import * as THREE from 'three';

const BASE_ATTRIBUTES = Object.freeze({
  alpha: false,
  depth: true,
  stencil: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false,
  failIfMajorPerformanceCaveat: false
});

/**
 * Bağlam sağlığını doğrular. Denetim 05'teki `null.precision` hatasının tam olarak
 * oluştuğu yer `getShaderPrecisionFormat` çağrısıdır; burada null dönerse anlaşılır
 * bir hata fırlatırız (Three.js'in içinde kriptik TypeError yerine).
 */
export function assertHealthyContext(context) {
  if (!context) throw new Error('WebGL2 bağlamı oluşturulamadı.');
  if (typeof context.isContextLost === 'function' && context.isContextLost()) {
    throw new Error('GPU bağlamı kayıp (context lost). Sayfayı yenilemek yerine "Yeniden dene" düğmesini kullanın.');
  }
  const vertex = context.getShaderPrecisionFormat?.(context.VERTEX_SHADER, context.HIGH_FLOAT);
  const fragment = context.getShaderPrecisionFormat?.(context.FRAGMENT_SHADER, context.HIGH_FLOAT);
  if (!vertex || !fragment) {
    throw new Error('GPU shader hassasiyeti okunamadı (WebGL bağlamı kullanılamıyor). Düşük kalitede yeniden deneyin.');
  }
  return true;
}

export function acquireContext(canvas, profile) {
  const attributes = { ...BASE_ATTRIBUTES, antialias: Boolean(profile?.antialias) };
  const context = canvas.getContext('webgl2', attributes);
  if (!context) {
    throw new Error('Bu tarayıcı WebGL2 sağlamıyor. Donanım hızlandırmayı açın veya güncel bir tarayıcı kullanın.');
  }
  assertHealthyContext(context);
  return context;
}

export function createRenderer({ canvas, profile }) {
  const context = acquireContext(canvas, profile);
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: Boolean(profile.antialias) });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // ACES + hafif pozlama: iç mekân beyazları yanmadan daha dolgun görünür.
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = Boolean(profile.shadows);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Statik güneş + statik mimari: gölge haritası yalnızca istendiğinde çizilir
  // (YS-05-12). Kapı hareketi/profil değişimi/resize bunu tetikler.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  let current = profile;
  let width = 1;
  let height = 1;

  function applyProfile(next) {
    current = next;
    renderer.shadowMap.enabled = Boolean(next.shadows);
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, current.maxDpr) * (current.resolutionScale || 1);
    renderer.setPixelRatio(Math.max(0.6, dpr));
    renderer.setSize(width, height, false);
  }

  function render(scene, camera) {
    renderer.render(scene, camera);
  }

  /** Gölge haritasını bir sonraki karede yeniden çiz (kapı hareketi, sahne değişimi). */
  function requestShadowUpdate() {
    renderer.shadowMap.needsUpdate = true;
  }

  function isContextLost() {
    return typeof context.isContextLost === 'function' ? context.isContextLost() : false;
  }

  function dispose() {
    window.removeEventListener('resize', resize);
    renderer.dispose();
    // DİKKAT: forceContextLoss() çağrılmaz. Aynı canvas üzerinde yeniden renderer
    // kurmak, kayıp bağlamda getShaderPrecisionFormat → null → TypeError üretir.
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    renderer,
    context,
    applyProfile,
    resize,
    render,
    requestShadowUpdate,
    dispose,
    isContextLost,
    get info() {
      return {
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        programs: renderer.info.programs?.length || 0,
        pixelRatio: renderer.getPixelRatio(),
        width,
        height
      };
    }
  };
}

/**
 * Ortam yansıması. PMREM render target'ı SAKLANIR ve teardown'da dispose edilir
 * (YS-05-05). Hata durumunda sahne yansımasız açılır (WEBGL-005).
 * @returns {Promise<null | {texture: THREE.Texture, target: THREE.WebGLRenderTarget}>}
 */
export async function createEnvironment(renderer, scene, enabled) {
  if (!enabled) {
    scene.environment = null;
    return null;
  }
  let pmrem = null;
  try {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    room.dispose?.();
    scene.environment = target.texture;
    scene.environmentIntensity = 0.55;
    return { texture: target.texture, target };
  } catch (error) {
    console.warn('Ortam haritası oluşturulamadı, yansımasız devam ediliyor:', error);
    scene.environment = null;
    return null;
  } finally {
    pmrem?.dispose();
  }
}

export function disposeEnvironment(environment, scene) {
  if (!environment) return;
  environment.target?.dispose?.();
  environment.texture?.dispose?.();
  if (scene) scene.environment = null;
}
