/**
 * SAHNE KURULUMU (headless) — Three.js nesneleri gerçekten üretiliyor mu?
 *
 * Tarayıcı yok, ama `buildScene` DOM'dan yalnızca `createElement('canvas')`
 * üzerinden faydalanıyor. Canvas 2D bağlamını sahteleyerek sahne kurulumunun
 * (materyaller, instancing, kit nesneleri, tabelalar, ışıklar) hatasız
 * tamamlandığını ve beklenen nesneleri ürettiğini doğruluyoruz.
 * Gerçek GPU çizimi kapsam dışı (bkz. docs/known-gaps.md TD-02).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { QUALITY_PROFILES } from '../../src/config.js';

// `three` çıplak import'u tarayıcıda import map ile çözülür; Node'da kanca gerekir.
register(new URL('../support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});
const THREE = await import('../../vendor/three/three.module.js');
const { createMaterials } = await import('../../src/render/materials.js');
const { buildScene } = await import('../../src/render/scene.js');

function fakeContext2d() {
  const gradient = { addColorStop() {} };
  return new Proxy(
    {},
    {
      get(target, prop) {
        if (prop === 'measureText') return () => ({ width: 10 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
        if (prop === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
        if (prop in target) return target[prop];
        return () => undefined;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      }
    }
  );
}

function fakeCanvas() {
  return {
    width: 1,
    height: 1,
    getContext() {
      return fakeContext2d();
    }
  };
}

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') return fakeCanvas();
      return {};
    },
    createElementNS() {
      return fakeCanvas();
    }
  };
}

const plan = buildPlan();
const world = assembleWorld(plan);
const profile = QUALITY_PROFILES.medium;

test('buildScene: hatasız kurulur, sahne ve kit öbekleri üretilir', () => {
  const scene = new THREE.Scene();
  const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
  const api = buildScene(world, { materials, quality: profile, scene });
  assert.ok(api.group, 'parça grubu yok');
  assert.ok(api.kit, 'kit bilgisi yok');
  assert.ok(api.kit.meshes > 0, `kit mesh yok (${api.kit.meshes})`);
  assert.equal(api.kit.placements, world.kitPlacements.length);
  assert.ok(api.kit.triangles > 1000, `kit üçgeni ${api.kit.triangles}`);
  assert.ok(api.instancing.buckets > 10, `parça öbeği ${api.instancing.buckets}`);
  assert.ok(api.instancing.tintedInstances > 100);
  assert.ok(api.signs.children.length > 0, 'tabela yok');
  api.dispose();
  assert.equal(scene.children.includes(api.group), false, 'sahne temizlenmedi');
  materials.dispose();
});

test('buildScene: kit mesh\'leri doğru instance sayısı ve malzeme grubu taşır', () => {
  const scene = new THREE.Scene();
  const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
  const api = buildScene(world, { materials, quality: profile, scene });

  const kitMeshes = [];
  api.group.traverse((object) => {
    if (object.isInstancedMesh && object.name.startsWith('kit:')) kitMeshes.push(object);
  });
  assert.equal(kitMeshes.length, api.kit.meshes);
  let instances = 0;
  const groups = new Set();
  for (const mesh of kitMeshes) {
    instances += mesh.count;
    assert.ok(mesh.geometry.getAttribute('position'), `${mesh.name}: pozisyon yok`);
    assert.ok(mesh.geometry.getAttribute('normal'), `${mesh.name}: normal yok`);
    assert.ok(mesh.geometry.getAttribute('color'), `${mesh.name}: renk yok`);
    assert.equal(mesh.instanceMatrix.count, mesh.count);
    assert.ok(mesh.frustumCulled, `${mesh.name}: culling kapalı`);
    assert.ok(mesh.boundingSphere || mesh.geometry.boundingSphere, `${mesh.name}: sınır küresi yok`);
    groups.add(mesh.name.split(':').pop());
  }
  // Her yerleşim en az bir grupta bir kez çizilmeli (cam/metal ek gruplar açar).
  assert.ok(instances >= api.kit.placements, `instance ${instances} < yerleşim ${api.kit.placements}`);
  for (const group of groups) {
    assert.ok(['solid', 'metal', 'glass', 'emissive'].includes(group), `bilinmeyen grup: ${group}`);
  }
  api.dispose();
  materials.dispose();
});

test('buildScene: düşük profilde gölge kapalı, kit yine çiziliyor', () => {
  const scene = new THREE.Scene();
  const materials = createMaterials({ textureSize: 32, anisotropy: 1 });
  const api = buildScene(world, { materials, quality: QUALITY_PROFILES.low, scene });
  assert.ok(api.kit.meshes > 0);
  const kitMeshes = [];
  api.group.traverse((object) => {
    if (object.isInstancedMesh && object.name.startsWith('kit:')) kitMeshes.push(object);
  });
  for (const mesh of kitMeshes) assert.equal(mesh.castShadow, false, `${mesh.name}: düşük profilde gölge`);
  api.dispose();
  materials.dispose();
});

test('kit kapalı dünya da sahne kurabilir (geri dönüş yolu)', () => {
  const scene = new THREE.Scene();
  const primitiveWorld = assembleWorld(plan, { kit: false });
  const materials = createMaterials({ textureSize: 32, anisotropy: 1 });
  const api = buildScene(primitiveWorld, { materials, quality: profile, scene });
  assert.equal(api.kit.meshes, 0);
  assert.ok(api.instancing.buckets > 10);
  api.dispose();
  materials.dispose();
});
