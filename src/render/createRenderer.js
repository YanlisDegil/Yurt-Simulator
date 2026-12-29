import * as THREE from "three";
import { CONFIG } from "../config.js?v=20261229-runtime-diagnostic-1";

export function createRenderer(canvas, isMobile) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: false,
    powerPreference: "high-performance",
    stencil: false
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? CONFIG.renderer.mobileDpr : CONFIG.renderer.desktopDpr));
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  renderer.info.autoReset = true;

  return renderer;
}

export function resizeRenderer(renderer, camera, width, height, isMobile) {
  if (!width || !height) return;
  const cap = isMobile ? CONFIG.renderer.mobileDpr : CONFIG.renderer.desktopDpr;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}