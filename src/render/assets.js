/**
 * CC0 VARLIK KÜTÜPHANESİ — Quaternius "Ultimate House Interior" paketi
 *
 * Depoda `public/models/*.glb` altında duran 7 CC0 model bugüne kadar
 * **hiç yüklenmiyordu** (TD-04 / YS-04-07): sahne tamamen prosedürel kutulardan
 * kuruluyordu. Bu modül hattı bağlar:
 *
 *   manifest → GLTFLoader ile indir/çöz → materyal normalizasyonu →
 *   geometriyi **yerleşim çerçevesine** pişir → instancing (statik) veya
 *   tek mesh (kapı kanadı, dinamik).
 *
 * Tasarım kuralları:
 *  - **Yerleşim değişmez.** Modeller mevcut açıklıklara/ayak izlerine sığdırılır;
 *    yeni mobilya eklenmez, ölçü tablosu (docs/asset-licenses.md) korunur.
 *  - **Yedek her zaman var.** Dosya yok/ağ hatası/bozuk GLB → o varlık
 *    `available=false` olur, çağıran taraf prosedürel geometriyi çizmeye devam eder.
 *    Oyun asla boş kalmaz (`onError` yalnız uyarı yazar).
 *  - **Materyal:** FBX dönüştürücüsünün şablon değerleri (metallic 0.4,
 *    roughness 0.415) normalize edilir; taban renkleri **korunur** (paketin
 *    görünümü bozulmasın). Cam, projenin `windowGlass` malzemesine bağlanır.
 *  - Saf ölçü kararları (`fitDoorLeaf`, `fitWindow`, `fitWallItem`) ve
 *    `planAssetSwaps` Three.js'siz çalışır; Node testlerinde doğrudan denenir.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mountLiftFor } from '../world/furniture.js';

export const MODEL_BASE = './models/';

/** Paket künyesi: lisans dosyası ve kaynak tek yerde tutulur (docs/asset-licenses.md). */
export const ASSET_PACK = Object.freeze({
  name: 'Quaternius — Ultimate House Interior Pack',
  license: 'CC0-1.0',
  source: 'https://quaternius.com/packs/ultimatehomeinterior.html',
  licenseFile: 'public/models/ASSET-LICENSE.txt'
});

/**
 * Model uzayı ölçüleri **ölçülmüştür** (glTF düğüm matrisleri uygulanmış hâl).
 * `tests/unit/assets.test.mjs` bu değerleri GLB'nin kendi erişimcilerinden
 * yeniden hesaplayıp karşılaştırır — manifest ile dosya ayrışırsa test kırmızı olur.
 */
export const ASSET_MANIFEST = Object.freeze({
  doorSingle: {
    file: 'Door_1.glb',
    label: 'Tek kanatlı kapı',
    usage: 'door',
    bounds: { min: [-1.736, 0, -0.21], max: [0, 4.188, 0.21] },
    /** Kanat levhasının kalınlığı (tutamaçlar ±0.21'e taşıyor). */
    slabDepth: 0.246,
    /** Kanat çerçevesi: menteşe x=0'da, gövde −x yönünde → aynalanır. */
    hinge: { flipX: true, shiftX: 0, node: null }
  },
  doorDouble: {
    file: 'Door_Double.glb',
    label: 'Çift kanatlı kapı',
    usage: 'door',
    bounds: { min: [-1.743, 0.004, -0.215], max: [1.74, 4.192, 0.215] },
    slabDepth: 0.251,
    /**
     * Modelde her kanadın **buluşma kenarı** x=0'da; menteşe dışta. Yerleşimde
     * menteşe pivotun merkezidir → kanat aynalanır ve `width` kadar ötelenir.
     */
    hinge: { shiftX: 1.736, nodes: ['Door_DoubleRight', 'Door_DoubleLeft'] }
  },
  window: {
    file: 'Window_Large1.glb',
    label: 'Pencere',
    usage: 'window',
    bounds: { min: [-0.916, 0, -0.071], max: [0.916, 1.698, 0.071] },
    anchor: [0, 0, 0]
  },
  mirror: {
    file: 'Bathroom_Mirror1.glb',
    label: 'Ayna',
    usage: 'wallItem',
    bounds: { min: [-0.324, -0.465, -0.04], max: [0.324, 0.465, 0.062] },
    /** Alt kenar y=0'a çekilir (duvara asılan eşya zeminden yükselir). */
    anchor: [0, -0.465, 0]
  },
  sink: {
    file: 'Bathroom_Sink.glb',
    label: 'Lavabo',
    usage: 'floorItem',
    bounds: { min: [-0.695, 0.151, -0.304], max: [0.695, 1.597, 0.512] },
    /** Modelin kaidesi y=0.151'de başlıyor; zemine oturt. */
    anchor: [0, -0.151, 0]
  },
  couch: {
    file: 'Couch_Medium1.glb',
    label: 'Koltuk',
    usage: 'floorItem',
    bounds: { min: [-2.344, -0.013, -1.183], max: [2.344, 1.897, 1.02] },
    anchor: [0, 0.013, 0]
  },
  bed: {
    file: 'Bed_Bunk.glb',
    label: 'Ranza',
    usage: 'unused',
    bounds: { min: [-0.898, -0.028, -1.999], max: [1.271, 2.997, 1.999] },
    anchor: [0, 0.028, 0],
    /** Oda kuralı "4 tek kişilik yatak": pakette tek kişilik yatak yok. */
    note: 'Ranza modeli tek kişilik yatak yerleşimine konmaz (oda kuralı).'
  }
});

export const ASSET_IDS = Object.freeze(Object.keys(ASSET_MANIFEST));

function size(entry) {
  const { min, max } = entry.bounds;
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}

export function assetSize(id) {
  const entry = ASSET_MANIFEST[id];
  if (!entry) return null;
  return size(entry);
}

// --- SAF ÖLÇÜ KARARLARI -------------------------------------------------------

/**
 * Kapı kanadı: model 1.736 geniş / 4.188 yüksek.
 *
 * Tek tip ölçek kullanılsaydı kanat açıklıktan **dar** kalıyordu (yükseklik
 * sınırı 0.50 ölçek veriyor, genişlik 0.57 istiyor) → menteşe ve kilit
 * tarafında 6 cm boşluk. Kanat bu yüzden eksen başına ölçeklenir: x = kanat
 * genişliği, y = kapı yüksekliği, z = x (kalınlık genişlikle orantılı).
 * Detaylar dikeyde ~%13 uzar; 40 cm'lik bir kapı için görünmez.
 */
export function fitDoorLeaf({ leafWidth, doorHeight, slab = 0.05 }) {
  const entry = ASSET_MANIFEST.doorSingle;
  const [modelWidth, modelHeight] = size(entry);
  const sx = leafWidth / modelWidth;
  const sy = doorHeight / modelHeight;
  // Kalınlık ayrı ölçeklenir: modelin 0.42 m'lik derinliği iki tutamacı da
  // içeriyor; levha 0.05 m olsun, tutamaçlar ±4 cm taşsın (gerçek kapı gibi).
  const sz = slab / entry.slabDepth;
  return [sx, sy, sz];
}

/** Pencere: model 1.832 × 1.698; açıklığı **tam** doldurur (kasa boşluğu yok). */
export function fitWindow({ width, height }) {
  const [modelWidth, modelHeight] = size(ASSET_MANIFEST.window);
  const sx = width / modelWidth;
  const sy = height / modelHeight;
  return [sx, sy, Math.min(sx, sy)];
}

/** Duvar eşyası (ayna): genişlik/yükseklik tam oturur, kalınlık ortalamadır. */
export function fitWallItem({ w, h }, id = 'mirror') {
  const [modelWidth, modelHeight] = size(ASSET_MANIFEST[id]);
  const sx = w / modelWidth;
  const sy = h / modelHeight;
  return [sx, sy, (sx + sy) / 2];
}

/**
 * Zemine oturan eşya (lavabo, koltuk): eksen başına ölçek.
 *
 * Lavaboda **tek tip ölçek işe yaramıyor**: model 1.39 m'lik çift lavabo,
 * yerleşimdeki yuva 0.62 m. Tek tip ölçekle basen 0.61 m'de (çocuk boyu) kalıyor;
 * yükseklik ölçeğiyle çarpınca 0.91 m'ye taşıp komşu lavaboya giriyor
 * (yerleşimler 0.65–0.75 m aralıkla). Bu yüzden x/z **ayak izine**, y
 * **yüksekliğe** oturtulur; oran en çok `maxAspect` kadar bozulur.
 */
export function fitFloorItem({ w, d, h }, id = 'sink', { maxAspect = 1.8 } = {}) {
  const [modelWidth, modelHeight, modelDepth] = size(ASSET_MANIFEST[id]);
  const sx = w / modelWidth;
  const sz = d / modelDepth;
  let sy = h / modelHeight;
  const cap = Math.min(sx, sz) * maxAspect;
  sy = Math.min(sy, cap);
  return [sx, sy, sz];
}

// --- YERLEŞİM PLANI (saf) -----------------------------------------------------

/** Değiştirilecek pencere ve mobilya yerleşimlerini üretir (yan etkisiz). */
export function planAssetSwaps(world, available = () => true) {
  const windows = [];
  const furniture = [];
  const skippedEntityIds = new Set();
  const floors = new Map((world.plan.floors || []).map((floor) => [floor.id, floor]));

  if (available('window')) {
    for (const win of world.plan.windows || []) {
      const floor = floors.get(win.floorId);
      const elevation = floor ? floor.elevation : 0;
      const height = win.height ?? win.header - win.sill;
      windows.push({
        id: win.id,
        position: [win.center.x, elevation + win.sill, win.center.z],
        // Duvar ekseni 'z' ise pencere 90° döner (model X ekseni boyunca geniş).
        rotY: win.wallDir === 'x' ? 0 : -Math.PI / 2,
        scale: fitWindow({ width: win.width, height })
      });
    }
  }

  const items = world.layout?.items || [];
  // Duvara asılan eşya zeminden yükselir; montaj kotu assemble ile aynı
  // fonksiyondan gelmeli (r16'da unutuldu: aynalar zemine düşmüştü).
  const liftOf = (item) => item.lift ?? (item.mount ? mountLiftFor(item.type) : 0);
  for (const item of items) {
    if (item.type === 'mirror' && available('mirror')) {
      furniture.push({
        id: item.id,
        type: item.type,
        assetId: 'mirror',
        position: [item.x, (floors.get(item.floorId)?.elevation ?? 0) + liftOf(item), item.z],
        rotY: item.rotY || 0,
        scale: fitWallItem({ w: item.w, h: item.h })
      });
      skippedEntityIds.add(item.id);
      continue;
    }
    if (item.type === 'sink' && available('sink')) {
      const scale = fitFloorItem({ w: item.w, d: item.d, h: item.h }, 'sink');
      furniture.push({
        id: item.id,
        type: item.type,
        assetId: 'sink',
        position: [item.x, (floors.get(item.floorId)?.elevation ?? 0) + liftOf(item), item.z],
        rotY: item.rotY || 0,
        scale
      });
      skippedEntityIds.add(item.id);
      continue;
    }
    if (item.type === 'couch' && available('couch')) {
      const scale = fitFloorItem({ w: item.w, d: item.d, h: item.h }, 'couch');
      furniture.push({
        id: item.id,
        type: item.type,
        assetId: 'couch',
        position: [item.x, (floors.get(item.floorId)?.elevation ?? 0) + liftOf(item), item.z],
        rotY: item.rotY || 0,
        scale
      });
      skippedEntityIds.add(item.id);
    }
  }

  return { windows, furniture, skippedEntityIds };
}

// --- MATERYAL ----------------------------------------------------------------

/** FBX şablon değerlerini normalize eder; camı projenin malzemesine bağlar. */
export function normalizeMaterial(material, { glass = null } = {}) {
  const name = (material.name || '').toLowerCase();
  if (glass && /glass/.test(name)) return glass;
  const cloned = material.clone();
  if (/mirror/i.test(name)) {
    cloned.metalness = 1;
    cloned.roughness = 0.04;
  } else if (/gold|metal|brass|chrome/i.test(name)) {
    cloned.metalness = 0.9;
    cloned.roughness = 0.3;
  } else {
    cloned.metalness = 0.04;
    cloned.roughness = 0.62;
  }
  cloned.side = THREE.FrontSide;
  return cloned;
}

// --- KÜTÜPHANE ----------------------------------------------------------------

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * @param {{base?: string, fetchImpl?: (url: string) => Promise<ArrayBuffer>,
 *          materials?: object, onError?: (id: string, error: Error) => void}} options
 */
export function createAssetLibrary({ base = MODEL_BASE, fetchImpl, materials = null, onError } = {}) {
  const loader = new GLTFLoader();
  const entries = new Map(); // id -> { groups: Map(materialName -> geometry), materials: Map, triangles, leaves }
  const errors = [];
  // Cam: paketin kendi malzemesi opak geliyor (FBX şablonu). Kütüphane kendi
  // şeffaf camını üretir; proje malzeme kaydı verilmişse onu kullanır.
  const glassMaterial =
    (materials?.get ? materials.get('windowGlass') : null) ||
    new THREE.MeshStandardMaterial({
      name: 'assetGlass',
      color: 0xc2d8e6,
      metalness: 0,
      roughness: 0.06,
      transparent: true,
      opacity: 0.3
    });
  const ownsGlass = !(materials?.get && materials.get('windowGlass'));

  async function fetchBuffer(url) {
    if (fetchImpl) return fetchImpl(url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} — ${url}`);
    return response.arrayBuffer();
  }

  function bakeGroups(root, transform) {
    const groups = new Map();
    const materialsByName = new Map();
    const geometries = [];
    root.updateMatrixWorld(true);
    const sceneMatrix = new THREE.Matrix4().copy(transform);
    root.traverse((node) => {
      if (!node.isMesh || !node.geometry) return;
      const geometry = node.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(sceneMatrix, node.matrixWorld));
      const material = normalizeMaterial(node.material, { glass: glassMaterial });
      const key = material.name || `mat${materialsByName.size}`;
      materialsByName.set(key, material);
      let list = groups.get(key);
      if (!list) {
        list = [];
        groups.set(key, list);
      }
      list.push(geometry);
      geometries.push(geometry);
    });
    const merged = new Map();
    let triangles = 0;
    for (const [key, list] of groups) {
      const geometry = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!geometry) continue;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      merged.set(key, geometry);
      const index = geometry.getIndex();
      triangles += (index ? index.count : geometry.attributes.position.count) / 3;
    }
    for (const geometry of geometries) geometry.dispose?.();
    return { groups: merged, materials: materialsByName, triangles };
  }

  async function loadEntry(id) {
    const entry = ASSET_MANIFEST[id];
    if (!entry) throw new Error(`bilinmeyen varlık: ${id}`);
    const buffer = await fetchBuffer(base + entry.file);
    const gltf = await new Promise((resolve, reject) => loader.parse(buffer, base, resolve, reject));
    const root = gltf.scene;
    const record = { id, file: entry.file, label: entry.label, leaves: null, groups: null, materials: null, triangles: 0 };

    if (entry.usage === 'door') {
      // Kanat(lar): menteşe merkezli, +X = serbest kenar, taban y=0.
      const nodes = entry.hinge.nodes || [null];
      record.leaves = nodes.map((nodeName, index) => {
        const target = nodeName ? root.getObjectByName(nodeName) : root;
        if (!target) throw new Error(`${entry.file}: "${nodeName}" düğümü yok`);
        // Kanat geometrisi "menteşe merkezli, +X serbest kenar" çerçevesine pişer.
        const transform = new THREE.Matrix4();
        const flip = entry.hinge.nodes ? index === 0 : entry.hinge.flipX !== false;
        if (flip) transform.premultiply(new THREE.Matrix4().makeRotationY(Math.PI));
        const shift = entry.hinge.shiftX ?? 0;
        if (shift) transform.premultiply(new THREE.Matrix4().makeTranslation(shift, 0, 0));
        const baked = bakeGroups(target, transform);
        record.triangles += baked.triangles;
        return baked;
      });
    } else {
      const [ax, ay, az] = entry.anchor || [0, 0, 0];
      const transform = new THREE.Matrix4().makeTranslation(-ax, -ay, -az);
      const baked = bakeGroups(root, transform);
      record.groups = baked.groups;
      record.materials = baked.materials;
      record.triangles = baked.triangles;
    }
    return record;
  }

  async function load(ids = ASSET_IDS) {
    const wanted = ids.filter((id) => ASSET_MANIFEST[id] && ASSET_MANIFEST[id].usage !== 'unused');
    await Promise.all(
      wanted.map(async (id) => {
        try {
          entries.set(id, await loadEntry(id));
        } catch (error) {
          errors.push({ id, message: error?.message || String(error) });
          onError?.(id, error);
        }
      })
    );
    return api;
  }

  function available(id) {
    const entry = ASSET_MANIFEST[id];
    if (!entry || entry.usage === 'unused') return false;
    return entries.has(id);
  }

  /** Kapı kanadı geometrileri (menteşe merkezli, model birimi). */
  function leaf(id, index = 0) {
    const record = entries.get(id);
    if (!record?.leaves) return null;
    return record.leaves[index] || record.leaves[0] || null;
  }

  /**
   * Statik yerleşimleri **instancing** ile çizer: varlık başına, malzeme başına
   * tek `InstancedMesh`. Ölçü yerleşimden gelir (eksen başına).
   */
  function buildBatch(id, placements, { castShadow = true, receiveShadow = true } = {}) {
    const record = entries.get(id);
    if (!record?.groups || !placements.length) return [];
    const meshes = [];
    for (const [key, geometry] of record.groups) {
      const material = record.materials.get(key) || new THREE.MeshStandardMaterial({ color: 0xcccccc });
      const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
      mesh.name = `asset:${id}:${key}`;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.userData = { assetId: id, instances: placements.length };
      placements.forEach((placement, i) => {
        _pos.set(...placement.position);
        _quat.setFromAxisAngle(Y_AXIS, placement.rotY || 0);
        const scale = placement.scale ?? [1, 1, 1];
        _scale.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
        _matrix.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(i, _matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      meshes.push(mesh);
    }
    return meshes;
  }

  function stats() {
    let triangles = 0;
    let files = 0;
    for (const record of entries.values()) {
      triangles += record.triangles;
      files += 1;
    }
    return { files, triangles, errors: errors.map((e) => e.id), loaded: [...entries.keys()] };
  }

  function dispose() {
    for (const record of entries.values()) {
      const groups = record.groups ? [...record.groups.values()] : [];
      for (const leafRecord of record.leaves || []) groups.push(...leafRecord.groups.values());
      for (const geometry of groups) geometry.dispose?.();
      const mats = record.materials ? [...record.materials.values()] : [];
      for (const leafRecord of record.leaves || []) mats.push(...leafRecord.materials.values());
      for (const material of mats) if (material !== glassMaterial) material.dispose?.();
    }
    entries.clear();
    if (ownsGlass) glassMaterial.dispose?.();
  }

  const api = {
    base,
    available,
    leaf,
    buildBatch,
    stats,
    dispose,
    load,
    get errors() {
      return errors.slice();
    }
  };
  return api;
}
