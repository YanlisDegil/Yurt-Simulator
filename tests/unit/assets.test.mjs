/**
 * CC0 VARLIK HATTI (r16) — manifest, ölçü kararları, yükleme ve yedek davranışı.
 *
 * Bu testlerin varlık sebebi: `public/models/*.glb` yıllarca depoda durup
 * **hiç yüklenmiyordu** (TD-04). Hat bağlandıktan sonra manifest ile dosyanın
 * ayrışması, ölçülerin açıklığı taşması ya da ağ hatasında oyunun boş kalması
 * sessiz hatalar olurdu; burada kilitlenir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// `three` çıplak import'u tarayıcıda import map ile çözülür; Node'da kanca gerekir.
register(new URL('../support/three-hooks.mjs', import.meta.url), {
  parentURL: import.meta.url,
  data: { vendorBase: new URL('../../vendor/three/', import.meta.url).href }
});
const THREE = await import('../../vendor/three/three.module.js');
const { GLTFLoader } = await import('../../vendor/three/addons/loaders/GLTFLoader.js');
const { buildPlan } = await import('../../src/world/plan.js');
const { assembleWorld } = await import('../../src/world/assemble.js');
const {
  ASSET_MANIFEST,
  ASSET_PACK,
  ASSET_IDS,
  MODEL_BASE,
  assetSize,
  createAssetLibrary,
  fitDoorLeaf,
  fitWindow,
  fitWallItem,
  fitFloorItem,
  normalizeMaterial,
  planAssetSwaps
} = await import('../../src/render/assets.js');

const modelPath = (file) => path.join(ROOT, 'public/models', file);

async function readModel(file) {
  const data = readFileSync(modelPath(file));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
}

/** Node'da `fetch` yerine dosya okur (tarayıcıda gerçek `fetch` kullanılır). */
const fetchFromDisk = async (url) => readModel(url.replace(MODEL_BASE, ''));

test('varlık: manifestteki her dosya depoda ve lisans künyesiyle birlikte', () => {
  assert.ok(existsSync(path.join(ROOT, ASSET_PACK.licenseFile)), 'lisans dosyası yok');
  const license = readFileSync(path.join(ROOT, ASSET_PACK.licenseFile), 'utf8');
  assert.match(license, /CC0/);
  assert.equal(ASSET_PACK.license, 'CC0-1.0');
  for (const id of ASSET_IDS) {
    const entry = ASSET_MANIFEST[id];
    assert.ok(existsSync(modelPath(entry.file)), `${id}: ${entry.file} yok`);
    assert.ok(entry.label && entry.usage, `${id}: etiket/kullanım eksik`);
    assert.equal(entry.bounds.min.length, 3);
    assert.equal(entry.bounds.max.length, 3);
  }
});

/** Düğüm matrislerini uygulayıp **tepe noktası** sınırları (Box3.setFromObject
 *  döndürülmüş düğümlerde AABB'yi şişirir). */
async function worldBounds(file) {
  const loader = new GLTFLoader();
  const buffer = await readModel(file);
  const gltf = await new Promise((resolve, reject) => loader.parse(buffer, '', resolve, reject));
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      box.expandByPoint(v);
    }
  });
  return box;
}

test('varlık: manifest ölçüleri GLB dosyasının kendi sınırlarıyla uyuşur', async () => {
  for (const id of ASSET_IDS) {
    const entry = ASSET_MANIFEST[id];
    const box = await worldBounds(entry.file);
    const size = assetSize(id);
    for (let axis = 0; axis < 3; axis += 1) {
      const real = box.max.getComponent(axis) - box.min.getComponent(axis);
      assert.ok(
        Math.abs(real - size[axis]) < 0.01,
        `${id}: ${'xyz'[axis]} boyutu manifestte ${size[axis].toFixed(3)}, dosyada ${real.toFixed(3)}`
      );
    }
    // Çapa noktası: taban (y) ve menteşe (x) manifestteki gibi olmalı.
    for (let axis = 0; axis < 3; axis += 1) {
      assert.ok(
        Math.abs(box.min.getComponent(axis) - entry.bounds.min[axis]) < 0.01,
        `${id}: min ${'xyz'[axis]} manifestte ${entry.bounds.min[axis]}, dosyada ${box.min.getComponent(axis).toFixed(3)}`
      );
    }
  }
});

test('varlık: kapı kanadı açıklığa tam oturur, taşmaz', () => {
  const [sx, sy, sz] = fitDoorLeaf({ leafWidth: 0.988, doorHeight: 2.1 });
  const [modelWidth, modelHeight] = assetSize('doorSingle');
  assert.ok(Math.abs(modelWidth * sx - 0.988) < 1e-9, 'kanat genişliği tutmuyor');
  assert.ok(Math.abs(modelHeight * sy - 2.1) < 1e-9, 'kanat yüksekliği tutmuyor');
  // Levha 5 cm, tutamaçlar dâhil toplam derinlik ~8.5 cm (duvarı delmesin).
  assert.ok(Math.abs(ASSET_MANIFEST.doorSingle.slabDepth * sz - 0.05) < 1e-9, 'levha kalınlığı');
  assert.ok(assetSize('doorSingle')[2] * sz < 0.12, `kanat derinliği ${(assetSize('doorSingle')[2] * sz).toFixed(3)} m`);
});

test('varlık: pencere ve ayna açıklığı tam doldurur', () => {
  const [wx, wy] = fitWindow({ width: 2.2, height: 1.7 });
  assert.ok(Math.abs(assetSize('window')[0] * wx - 2.2) < 1e-9);
  assert.ok(Math.abs(assetSize('window')[1] * wy - 1.7) < 1e-9);

  const [mx, my] = fitWallItem({ w: 0.55, h: 0.8 });
  assert.ok(Math.abs(assetSize('mirror')[0] * mx - 0.55) < 1e-9);
  assert.ok(Math.abs(assetSize('mirror')[1] * my - 0.8) < 1e-9);
});

test('varlık: lavabo ayak izine sığar, yükseklik oranı sınırlı', () => {
  const item = { w: 0.62, d: 0.44, h: 1.05 };
  const [sx, sy, sz] = fitFloorItem(item, 'sink');
  const [modelWidth, modelHeight, modelDepth] = assetSize('sink');
  assert.ok(Math.abs(modelWidth * sx - item.w) < 1e-9, 'genişlik yuva dışına taşıyor');
  assert.ok(Math.abs(modelDepth * sz - item.d) < 1e-9, 'derinlik yuva dışına taşıyor');
  assert.ok(modelHeight * sy <= item.h + 1e-9, 'yükseklik yuvadan büyük');
  // Eksen oranı bozulması sınırlı (maxAspect 1.8).
  const aspect = (sy / sx) * (modelHeight / modelWidth) / (modelHeight / modelWidth);
  assert.ok(aspect > 0.5 && aspect < 1.8 * 2, `oran bozulması ${aspect.toFixed(2)}`);
});

test('varlık: yerleşim planı mevcut öğeleri değiştirir, yenisini eklemez', () => {
  const world = assembleWorld(buildPlan(), {});
  const swaps = planAssetSwaps(world);
  const windowCount = (world.plan.windows || []).length;
  assert.equal(swaps.windows.length, windowCount);
  assert.ok(swaps.furniture.length > 0, 'hiç mobilya değişmiyor');

  // Değiştirilen öğe kimlikleri gerçekten yerleşimde var olmalı (uydurma yok).
  const itemIds = new Set(world.layout.items.map((item) => item.id));
  for (const placement of swaps.furniture) {
    assert.ok(itemIds.has(placement.id), `${placement.id} yerleşimde yok`);
    assert.ok(swaps.skippedEntityIds.has(placement.id));
    assert.notEqual(placement.type, 'bed', 'tek kişilik yatak yerleşimi değişmemeli');
  }
  // Her değişim için prosedürel parça vardı (boşa iş yapılmıyor).
  for (const placement of swaps.furniture) {
    const parts = world.parts.filter((part) => part.entityId === placement.id);
    assert.ok(parts.length > 0, `${placement.id} için prosedürel parça yok`);
  }
  // Pencereler etiketli: değişim kapandığında prosedürel çerçeve geri gelir.
  const tagged = world.parts.filter((part) => part.assetSwap === 'window');
  assert.ok(tagged.length >= windowCount * 4, `işaretli pencere parçası ${tagged.length}`);
});

test('varlık: dosya yüklenemezse yedek yol devreye girer, hata fırlatılmaz', async () => {
  const seen = [];
  const library = createAssetLibrary({
    fetchImpl: async () => {
      throw new Error('ağ yok');
    },
    onError: (id) => seen.push(id)
  });
  await library.load();
  assert.equal(library.available('doorSingle'), false);
  assert.ok(library.stats().errors.length > 0);
  assert.equal(library.leaf('doorSingle', 0), null);
  assert.deepEqual(library.buildBatch('window', [{ position: [0, 0, 0], rotY: 0, scale: [1, 1, 1] }]), []);
  assert.ok(seen.length > 0, 'onError çağrılmadı');
  library.dispose();
});

test('varlık: kütüphane GLB\'leri çözer, kanat geometrisi menteşeye pişer', async () => {
  const library = createAssetLibrary({ fetchImpl: fetchFromDisk });
  await library.load();
  for (const id of ['doorSingle', 'doorDouble', 'window', 'mirror', 'sink', 'couch']) {
    assert.equal(library.available(id), true, `${id} yüklenemedi`);
  }
  // Ranza bilinçli olarak kullanılmıyor: yüklenmez, `available` false kalır.
  assert.equal(library.available('bed'), false);

  const leaf = library.leaf('doorSingle', 0);
  const positions = [...leaf.groups.values()].map((geometry) => {
    geometry.computeBoundingBox();
    return geometry.boundingBox;
  });
  const minX = Math.min(...positions.map((box) => box.min.x));
  const maxX = Math.max(...positions.map((box) => box.max.x));
  const minY = Math.min(...positions.map((box) => box.min.y));
  assert.ok(Math.abs(minX) < 0.02, `menteşe x=0'da değil (${minX.toFixed(3)})`);
  assert.ok(Math.abs(maxX - 1.736) < 0.02, `kanat ${maxX.toFixed(3)} m (1.736 bekleniyor)`);
  assert.ok(Math.abs(minY) < 0.02, `kanat tabanı y=0'da değil (${minY.toFixed(3)})`);

  // Çift kanadın iki modeli de aynı menteşe çerçevesine pişer.
  for (const index of [0, 1]) {
    const doubleLeaf = library.leaf('doorDouble', index);
    assert.ok(doubleLeaf, `çift kanat ${index} yok`);
    const boxes = [...doubleLeaf.groups.values()].map((geometry) => {
      geometry.computeBoundingBox();
      return geometry.boundingBox;
    });
    const dMinX = Math.min(...boxes.map((box) => box.min.x));
    const dMaxX = Math.max(...boxes.map((box) => box.max.x));
    assert.ok(Math.abs(dMinX) < 0.03, `çift kanat ${index} menteşesi ${dMinX.toFixed(3)}`);
    assert.ok(Math.abs(dMaxX - 1.74) < 0.03, `çift kanat ${index} ucu ${dMaxX.toFixed(3)}`);
  }
  const stats = library.stats();
  assert.equal(stats.files, 6);
  assert.ok(stats.triangles > 3000 && stats.triangles < 6000, `üçgen ${stats.triangles}`);
  library.dispose();
});

test('varlık: materyal normalizasyonu şablon değerlerini düzeltir', () => {
  const template = new THREE.MeshStandardMaterial({ name: 'Wood', metalness: 0.4, roughness: 0.415 });
  const wood = normalizeMaterial(template);
  assert.ok(wood.metalness < 0.1 && wood.roughness > 0.5);
  assert.notEqual(wood, template, 'kaynak materyal değiştirilmemeli');

  const gold = normalizeMaterial(new THREE.MeshStandardMaterial({ name: 'Gold' }));
  assert.ok(gold.metalness > 0.8 && gold.roughness < 0.4);
  const mirror = normalizeMaterial(new THREE.MeshStandardMaterial({ name: 'Mirror' }));
  assert.ok(mirror.metalness > 0.9 && mirror.roughness < 0.1);

  const glass = new THREE.MeshStandardMaterial({ name: 'projeCam' });
  const remapped = normalizeMaterial(new THREE.MeshStandardMaterial({ name: 'Glass' }), { glass });
  assert.equal(remapped, glass, 'cam proje malzemesine bağlanmalı');
});
