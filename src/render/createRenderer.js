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
import { buildEnvironment } from './environment.js';
import { createColorGradePass, presetParams } from './color-grade.js';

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

/**
 * @param {{canvas: HTMLCanvasElement, profile: object, grade?: {enabled?: boolean, params?: object}}} options
 *   `grade` — r24 renk derecelendirme geçişi. Varsayılan: açık, "gündüz" preseti.
 *   Geçiş, sahneyi HDR bir render target'a çizip tam ekran quad'da ACES +
 *   sRGB + derecelendirme uygular; `toneMappingExposure` korunur.
 */
export function createRenderer({ canvas, profile, grade = null }) {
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

  // --- r24 renk derecelendirme geçişi -------------------------------------
  const gradeEnabled = grade?.enabled !== false;
  let gradePass = null;
  if (gradeEnabled) {
    gradePass = createColorGradePass({
      THREE,
      renderer,
      params: grade?.params ?? presetParams('gunduz'),
      samples: profile?.antialias ? 4 : 0
    });
    gradePass.setToneExposure(renderer.toneMappingExposure);
  }

  function applyProfile(next) {
    current = next;
    renderer.shadowMap.enabled = Boolean(next.shadows);
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  /** Derecelendirme parametrelerini günceller (saat döngüsü her karede çağırır). */
  function setGradeParams(params) {
    gradePass?.setParams(params);
  }

  /** Derecelendirmeyi aç/kapat: kapalıyken sahne doğrudan tuvale çizilir. */
  function setGradeEnabled(enabled) {
    if (gradePass) gradePass.enabled = Boolean(enabled);
  }

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, current.maxDpr) * (current.resolutionScale || 1);
    renderer.setPixelRatio(Math.max(0.6, dpr));
    renderer.setSize(width, height, false);
    // Geçiş hedefi çizim tamponuyla aynı boyutta olmalı (aksi hâlde ölçek kaybı).
    const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
    gradePass?.setSize(buffer.x, buffer.y);
  }

  function render(scene, camera) {
    if (gradePass && gradePass.enabled) {
      gradePass.setToneExposure(renderer.toneMappingExposure);
      gradePass.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(null);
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
    gradePass?.dispose();
    gradePass = null;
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
    setGradeParams,
    setGradeEnabled,
    requestShadowUpdate,
    dispose,
    isContextLost,
    get grade() {
      return gradePass
        ? { enabled: gradePass.enabled, params: gradePass.params, target: gradePass.target }
        : null;
    },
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
 * Ortam yansıması (IBL). r17'den beri **HDRI** (`models/hdri/sky.hdr`) kullanılır;
 * dosya yoksa/parse edilemezse prosedürel `RoomEnvironment` yedeğine düşer
 * (WEBGL-005). Ayrıntı ve geri alma sözleşmesi: `src/render/environment.js`.
 *
 * PMREM render target'ı SAKLANIR ve teardown'da dispose edilir (YS-05-05);
 * `scene.background`/`environmentRotation` kurulum öncesi hâline döner.
 * @returns {Promise<null | {source:'hdri'|'procedural', texture: THREE.Texture, target: THREE.WebGLRenderTarget}>}
 */
export async function createEnvironment(renderer, scene, enabled, deps) {
  if (!enabled) {
    scene.environment = null;
    return null;
  }
  return buildEnvironment(renderer, scene, deps);
}

export { disposeEnvironment } from './environment.js';
