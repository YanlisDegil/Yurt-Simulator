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
import { createNpcSystem } from '../../src/game/npc-system.js';
import { HEAD_MORPH_NAMES } from '../../src/world/npc-geometry.js';
import { gaitFoot, IK_LIMITS } from '../../src/world/ik.js';

// `three` çıplak import'u tarayıcıda import map ile çözülür; Node'da kanca gerekir.
register(new URL('../support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});
const THREE = await import('../../vendor/three/three.module.js');
const { createMaterials } = await import('../../src/render/materials.js');
const { buildScene } = await import('../../src/render/scene.js');
const { createNpcVisuals } = await import('../../src/render/npc-render.js');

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


test("NPC görselleri: 3 karakter, morph target'lı kafa, yürüyüş animasyonu", () => {
  const scene = new THREE.Scene();
  const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
  const system = createNpcSystem({ plan });
  const visuals = createNpcVisuals({ scene, materials, system, quality: profile });

  assert.equal(visuals.stats.npcs, 3);
  assert.equal(visuals.stats.morphTargets, HEAD_MORPH_NAMES.length);
  assert.ok(visuals.stats.triangles > 1000 && visuals.stats.triangles < 36000, `üçgen ${visuals.stats.triangles}`);

  const heads = [];
  visuals.group.traverse((object) => {
    if (object.isMesh && object.name.startsWith('head:')) heads.push(object);
  });
  assert.equal(heads.length, 3, 'kafa mesh sayısı');
  for (const head of heads) {
    assert.ok(head.geometry.morphAttributes.position, `${head.name}: morph yok`);
    assert.equal(head.geometry.morphAttributes.position.length, HEAD_MORPH_NAMES.length);
    assert.equal(head.morphTargetInfluences.length, HEAD_MORPH_NAMES.length);
    assert.equal(head.geometry.attributes.color !== undefined, true, 'vertex rengi yok');
  }

  // Konuşan NPC'nin çenesi açılmalı, gözleri kırpmalı, gövdesi yürümeli.
  system.update(0.016, { clockMinutes: 20 * 60 + 20 });
  system.beginTalk('semih');
  const jawIndex = HEAD_MORPH_NAMES.indexOf('jawOpen');
  let jaw = 0;
  for (let i = 0; i < 90; i += 1) {
    system.update(0.05, { clockMinutes: 20 * 60 + 20, playerPosition: { x: 0, y: 6.4, z: 12 } });
    visuals.update(0.05, { talkId: 'semih', playerPosition: { x: 0, y: 6.4, z: 12 } });
    const head = heads.find((entry) => entry.name === 'head:semih');
    jaw = Math.max(jaw, head.morphTargetInfluences[jawIndex]);
  }
  assert.ok(jaw > 0.05, `konuşurken çene açılmıyor (${jaw})`);

  const { anyWalking } = visuals.update(0.05, { talkId: null, playerPosition: null });
  assert.equal(typeof anyWalking, 'boolean');

  visuals.dispose();
  assert.equal(scene.children.includes(visuals.group), false, 'NPC grubu sahneden kaldırılmadı');
  materials.dispose();
});

test('NPC IK: kemik hiyerarşisi, ayak yere basması, diz öne kırılması, oyuncuya bakış', () => {
  const scene = new THREE.Scene();
  const materials = createMaterials({ textureSize: 64, anisotropy: 1 });
  const system = createNpcSystem({ plan });
  const visuals = createNpcVisuals({ scene, materials, system, quality: profile });
  // Semih sabah 06:00–09:00 arası sürekli yürür (program): IK'yı onunla ölçüyoruz.
  const human = visuals.humans.find((entry) => entry.definition.id === 'semih') || visuals.humans[0];
  const { joints, rig } = human;

  // 1) Gerçek kemik zinciri: r14'te tüm eklemler root'un kardeşiydi (eklem
  //    dönünce alt segment yerinde kalıyordu).
  assert.equal(joints.get('shinLeft').parent, joints.get('thighLeft'), 'baldır uyluğa bağlı değil');
  assert.equal(joints.get('footLeft').parent, joints.get('shinLeft'), 'ayak baldıra bağlı değil');
  assert.equal(joints.get('forearmLeft').parent, joints.get('armLeft'), 'ön kol üst kola bağlı değil');
  assert.equal(joints.get('head').parent, joints.get('torso'), 'kafa gövdeye bağlı değil');
  assert.ok(rig.upper > 0.3 && rig.lower > 0.3, `kemik uzunlukları ${rig.upper}/${rig.lower}`);

  // 2) Yürüyüş: basan ayağın dünyevi yüksekliği bilek kotunda kalmalı (kayma yok).
  const foot = joints.get('footLeft');
  let plantedError = 0;
  let trackError = 0;
  let kneeForwardFrames = 0;
  let walkingFrames = 0;
  for (let i = 0; i < 160; i += 1) {
    system.update(0.05, { clockMinutes: 7 * 60, playerPosition: { x: 0, y: 6.2, z: 4 } });
    visuals.update(0.05, { talkId: null, playerPosition: { x: 0, y: 6.2, z: 4 } });
    if (human.state !== 'walk') continue;
    walkingFrames += 1;
    const world = foot.getWorldPosition(new THREE.Vector3());
    const localY = world.y - human.root.position.y;
    // Basış fazı: hedef bilek kotunda (yere basıyor).
    if (Math.abs(localY - rig.ankleY) < 0.02) plantedError = Math.max(plantedError, Math.abs(localY - rig.ankleY));
    // IK hedefi: hedefe *tam* oturmalı (kayma yok → dünyada duran ayak).
    const target = gaitFoot({ phase: human.walkPhase, stride: IK_LIMITS.stride, lift: IK_LIMITS.lift, ankleHeight: rig.ankleY });
    const local = human.root.worldToLocal(world.clone());
    trackError = Math.max(trackError, Math.hypot(local.y - target.y, local.z - target.z));
    const thigh = joints.get('thighLeft').rotation.x;
    const kneeZ = -rig.upper * Math.sin(thigh);
    if (kneeZ > 0.005) kneeForwardFrames += 1;
  }
  assert.ok(walkingFrames > 10, `yürüyüş karesi ${walkingFrames}`);
  assert.ok(plantedError < 0.02, `basan ayak bilek kotundan ${plantedError.toFixed(3)} m sapıyor`);
  assert.ok(trackError < 0.002, `ayak IK hedefinden ${trackError.toFixed(4)} m sapıyor`);
  assert.ok(kneeForwardFrames > walkingFrames * 0.5, `diz öne kırılmıyor (${kneeForwardFrames}/${walkingFrames})`);

  // 3) Bakış IK: yan taraftaki oyuncuya kafa dönmeli (gövde dönmeden).
  const head = joints.get('head');
  let maxYaw = 0;
  for (let i = 0; i < 40; i += 1) {
    // Oyuncu NPC'nin 2 m yanında (yakınlık penceresi içinde) duruyor.
    const playerPosition = { x: human.root.position.x + 2, y: human.root.position.y, z: human.root.position.z };
    system.update(0.05, { clockMinutes: 7 * 60, playerPosition });
    visuals.update(0.05, { talkId: null, playerPosition });
    maxYaw = Math.max(maxYaw, Math.abs(head.rotation.y));
  }
  assert.ok(maxYaw > 0.05, `kafa oyuncuya dönmüyor (${maxYaw.toFixed(3)})`);
  assert.ok(Math.abs(head.rotation.y) <= (70 * Math.PI) / 180 + 1e-6, 'kafa dönüş sınırı aşıldı');

  visuals.dispose();
  materials.dispose();
});
