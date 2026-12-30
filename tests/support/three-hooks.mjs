/**
 * Node çözümleme kancası: `three` ve `three/addons/*` çıplak import'larını
 * depodaki `vendor/three/` kopyasına yönlendirir.
 *
 * Tarayıcıda bu eşleme `index.html` import map'i ile yapılır; Node'da ise
 * `node_modules` bulunmadığı için bu kanca gerekir. Böylece render hattı
 * (materials / scene / instancing) gerçek Three.js ile headless test edilebilir.
 *
 * Kanca ayrı bir iş parçacığında çalışır ve orada `import.meta.url` güvenilir
 * değildir; bu yüzden kök dizin `register()` çağrısında `data` ile geçilir:
 *
 *   register(new URL('../support/three-hooks.mjs', import.meta.url), {
 *     parentURL: import.meta.url,
 *     data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
 *   });
 */

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let vendorBase = null;

export function initialize(data) {
  if (data?.vendorBase) vendorBase = new URL(data.vendorBase);
}

function base() {
  return vendorBase || new URL(`file://${process.cwd()}/vendor/three/`);
}

export async function resolve(specifier, context, nextResolve) {
  let target = null;
  if (specifier === 'three') {
    target = new URL('three.module.js', base());
  } else if (specifier.startsWith('three/addons/')) {
    // 'three/addons/utils/x.js' → vendor/three/addons/utils/x.js
    const candidate = new URL(specifier.slice('three/'.length), base());
    if (existsSync(fileURLToPath(candidate))) target = candidate;
  }
  if (target) {
    return { url: target.href, shortCircuit: true, format: 'module' };
  }
  return nextResolve(specifier, context);
}
