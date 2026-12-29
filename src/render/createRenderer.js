/**
 * RENDERER — WebGL bağlamı, kalite profili ve yeniden boyutlandırma.
 *
 * Kalite profili gerçekten şunları değiştirir: piksel oranı (DPR), gölge açık/kapalı
 * ve gölge haritası boyutu, kenar yumuşatma (bağlam kurulurken), anizotropi,
 * aktif nokta ışığı sayısı ve ortam yansımaları. Profil değişiminde siyah kare
 * oluşmaması için yeniden boyutlandırma tek karede ve senkron yapılır.
 */

import * as THREE from 'three';

export function createRenderer({ canvas, profile }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: profile.antialias,
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = profile.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;

  let current = profile;
  let width = 1;
  let height = 1;

  function applyProfile(next) {
    current = next;
    renderer.shadowMap.enabled = next.shadows;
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

  function dispose() {
    renderer.dispose();
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    renderer,
    applyProfile,
    resize,
    render,
    dispose,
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

export async function applyEnvironment(renderer, scene, enabled) {
  if (!enabled) return null;
  try {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    const texture = pmrem.fromScene(environment, 0.04).texture;
    scene.environment = texture;
    scene.environmentIntensity = 0.55;
    environment.dispose?.();
    pmrem.dispose();
    return texture;
  } catch (error) {
    // Ortam yansıması kritik değildir: başarısız olursa sahne yine açılır.
    console.warn('Ortam haritası oluşturulamadı, yansımasız devam ediliyor:', error);
    scene.environment = null;
    return null;
  }
}
