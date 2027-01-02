/**
 * SAHNE KURUCUSU — montajlanmış dünyayı Three.js sahnesine çevirir.
 *
 * Performans stratejisi:
 *  - Statik mimari + mobilya parçaları (kind|malzeme|gölge) gruplarına ayrılır
 *    ve InstancedMesh ile tek çizim çağrısında çizilir (binlerce parça, ~60 çağrı).
 *  - Oda etiketleri kat başına tek atlas dokusu + tek birleşik geometri.
 *  - Nokta ışıkları havuzlanır: yalnızca oyuncuya en yakın N ışık aktiftir.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groupPartsIntoBuckets } from './instancing.js';
import { tintFor, scaleJitterFor, isDecoratedPart } from './variation.js';
import { buildKitGeometry } from '../world/kit-geometry.js';
import { KIT_BUILDERS } from '../world/kit.js';
import { groupKitPlacements, dimensionKey } from './kit-instancing.js';
import { planAssetSwaps } from './assets.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 12, 1);

const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _qYaw = new THREE.Quaternion();

const _color = new THREE.Color();

/**
 * Parça → dünya matrisi.
 *
 * `rot` **dizi** olarak beklenir `[x, y, z]`; geriye dönük güvenlik için
 * `{x, y, z}` nesnesi de kabul edilir. (r19: çamaşır makinesi kapak camı
 * `{x: π/2}` ile tanımlıydı → `part.rot[0]` undefined → Euler NaN → matris NaN →
 * parça hiç çizilmiyordu; ışın izleme aracı bunu ortaya çıkardı.)
 */
export function partMatrix(part, target, scaleMultiplier = 1) {
  _position.set(part.c[0], part.c[1], part.c[2]);
  _qYaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), part.yaw || 0);
  if (part.rot) {
    const rot = part.rot;
    const rx = Array.isArray(rot) ? rot[0] : rot.x;
    const ry = Array.isArray(rot) ? rot[1] : rot.y;
    const rz = Array.isArray(rot) ? rot[2] : rot.z;
    _euler.set(rx || 0, ry || 0, rz || 0);
    _quat.setFromEuler(_euler);
    _quat.premultiply(_qYaw);
  } else {
    _quat.copy(_qYaw);
  }
  if (part.kind === 'cyl') _scale.set(part.r, part.h, part.r);
  else _scale.set(part.s[0], part.s[1], part.s[2]);
  if (scaleMultiplier !== 1) _scale.multiplyScalar(scaleMultiplier);
  return target.compose(_position, _quat, _scale);
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

export function buildScene(world, { materials, quality, scene, assets = null }) {
  const geometry = new THREE.Group();
  geometry.name = 'world';

  // CC0 varlık değişimi (r16): pencere/ayna/lavabo yerleşimleri GLB modeliyle
  // çizilir. Yerleşim DEĞİŞMEZ; yalnız o öğenin prosedürel parçaları düşer.
  // Varlık yüklenemediyse `swaps` boş kalır ve her şey prosedürel kalır.
  const swaps = assets ? planAssetSwaps(world, (id) => assets.available(id)) : null;
  const swappedWindows = Boolean(swaps && swaps.windows.length);
  const swappedIds = swaps ? swaps.skippedEntityIds : new Set();
  const parts =
    swappedWindows || swappedIds.size
      ? world.parts.filter((part) => {
          if (swappedWindows && part.assetSwap === 'window') return false;
          if (part.entityId && swappedIds.has(part.entityId)) return false;
          return true;
        })
      : world.parts;

  // Kat + sektör bazlı instancing: kamera bir kattayken diğer katlar çizilmez.
  const grouped = groupPartsIntoBuckets(parts, world.plan.floors, {
    maxBuckets: quality.instancingBudget || 220,
    sectorSize: quality.sectorSize || 9.4
  });
  const buckets = grouped.buckets;

  const meshes = [];
  let tintedInstances = 0;
  for (const bucket of buckets.values()) {
    const material = materials.get(bucket.mat);
    const instanced = new THREE.InstancedMesh(bucket.kind === 'cyl' ? CYL : BOX, material, bucket.parts.length);
    instanced.name = `parts:${bucket.floorId}:${bucket.sector ?? '-'}:${bucket.mat}:${bucket.kind}`;
    const castShadow = bucket.shadow === 'both' || bucket.shadow === 'cast';
    instanced.castShadow = castShadow && quality.shadows;
    instanced.receiveShadow = bucket.shadow !== 'none';
    // Prosedürel örnekleme: her instance deterministik renk/ölçek sapması alır.
    const variable = bucket.parts.some(isDecoratedPart);
    for (let i = 0; i < bucket.parts.length; i += 1) {
      const part = bucket.parts[i];
      partMatrix(part, _matrix, variable ? scaleJitterFor(part, i) : 1);
      instanced.setMatrixAt(i, _matrix);
      // r19: ışın izlemeli AO çarpanı (yoksa 1 → r18 görünümü korunur).
      const ao = part.ao ?? 1;
      if (variable || ao !== 1) {
        const [r, g, b] = variable ? tintFor(part, i) : [1, 1, 1];
        _color.setRGB(r * ao, g * ao, b * ao);
        instanced.setColorAt(i, _color);
        if (isDecoratedPart(part)) tintedInstances += 1;
      }
    }
    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    instanced.computeBoundingSphere();
    instanced.frustumCulled = true;
    geometry.add(instanced);
    meshes.push(instanced);
  }

  scene.add(geometry);

  // ---- Kit nesneleri (Tur C): tür + ölçü başına tek geometri, instancing ----
  const kitGeometryCache = new Map();
  const kitGeometries = [];
  const kitMeshes = [];
  let kitTriangles = 0;

  function kitGeometryFor(type, variant) {
    const cacheKey = `${type}|${variant}`;
    const cached = kitGeometryCache.get(cacheKey);
    if (cached) return cached;
    const [w, d, h] = variant.split('x').map(Number);
    const built = KIT_BUILDERS[type]?.({ type, w, d, h });
    if (!built) return null;
    const geometryData = buildKitGeometry(built.parts);
    const byGroup = new Map();
    for (const group of geometryData.groups) {
      const buffer = new THREE.BufferGeometry();
      buffer.setAttribute('position', new THREE.Float32BufferAttribute(group.positions, 3));
      buffer.setAttribute('normal', new THREE.Float32BufferAttribute(group.normals, 3));
      buffer.setAttribute('color', new THREE.Float32BufferAttribute(group.colors, 3));
      buffer.setIndex(group.indices);
      buffer.computeBoundingSphere();
      byGroup.set(group.name, buffer);
      kitGeometries.push(buffer);
    }
    const entry = { byGroup, triCount: geometryData.triCount };
    kitGeometryCache.set(cacheKey, entry);
    return entry;
  }

  const kitGrouped = groupKitPlacements(world.kitPlacements || [], world.plan.floors, {
    maxBuckets: Math.max(40, Math.round((quality.instancingBudget || 220) * 0.6)),
    sectorSize: quality.sectorSize || 9.4
  });
  const _kitPos = new THREE.Vector3();
  const _kitQuat = new THREE.Quaternion();
  const _kitScale = new THREE.Vector3(1, 1, 1);
  const _kitMatrix = new THREE.Matrix4();
  for (const bucket of kitGrouped.buckets.values()) {
    const variant = bucket.variant || dimensionKey(bucket.placements[0]);
    const entry = kitGeometryFor(bucket.type, variant);
    if (!entry) continue;
    for (const [groupName, buffer] of entry.byGroup) {
      const materialKey = `kit${groupName[0].toUpperCase()}${groupName.slice(1)}`;
      const material = materials.get(materialKey);
      const instanced = new THREE.InstancedMesh(buffer, material, bucket.placements.length);
      instanced.name = `kit:${bucket.type}:${variant}:${groupName}`;
      instanced.castShadow = quality.shadows && groupName !== 'glass';
      instanced.receiveShadow = groupName !== 'glass';
      bucket.placements.forEach((placement, index) => {
        _kitPos.set(placement.x, placement.elevation + (placement.lift || 0), placement.z);
        _kitQuat.setFromAxisAngle(Y_AXIS, placement.rotY || 0);
        _kitMatrix.compose(_kitPos, _kitQuat, _kitScale);
        instanced.setMatrixAt(index, _kitMatrix);
        const [r, g, b] = tintFor(
          { entityType: 'furniture', entityId: placement.id, c: [placement.x, placement.elevation, placement.z] },
          0
        );
        const ao = placement.ao ?? 1;
        _color.setRGB(r * ao, g * ao, b * ao);
        instanced.setColorAt(index, _color);
      });
      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
      instanced.computeBoundingSphere();
      instanced.frustumCulled = true;
      geometry.add(instanced);
      kitMeshes.push(instanced);
      kitTriangles += entry.triCount * bucket.placements.length;
    }
  }

  // ---- CC0 varlıkları: pencere + duvar/zemin eşyaları (r16) ----
  const assetMeshes = [];
  const assetStats = { windows: 0, furniture: 0, meshes: 0, triangles: 0 };
  if (swaps) {
    const batches = [
      ['window', swaps.windows],
      ...Object.values(
        swaps.furniture.reduce((acc, placement) => {
          (acc[placement.assetId] ||= []).push(placement);
          return acc;
        }, {})
      ).map((list) => [list[0].assetId, list])
    ];
    for (const [assetId, placements] of batches) {
      if (!placements.length) continue;
      const built = assets.buildBatch(assetId, placements, {
        castShadow: Boolean(quality.shadows),
        receiveShadow: true
      });
      for (const mesh of built) {
        geometry.add(mesh);
        assetMeshes.push(mesh);
        assetStats.meshes += 1;
        assetStats.triangles += ((mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3) * placements.length;
      }
      if (assetId === 'window') assetStats.windows += placements.length;
      else assetStats.furniture += placements.length;
    }
  }

  // ---- Oda etiketleri: kat başına tek atlas + tek geometri ----
  const signsGroup = new THREE.Group();
  signsGroup.name = 'signs';
  const signMaterials = [];
  const signGeometries = [];

  const floors = world.plan.floors;
  for (const floor of floors) {
    const signs = world.signs.filter((sign) => {
      const y = sign.position[1];
      return y >= floor.elevation - 0.1 && y < floor.elevation + floor.height;
    });
    if (!signs.length) continue;

    const columns = 4;
    const rows = Math.ceil(signs.length / columns);
    const cellW = 256;
    const cellH = 64;
    const canvas = document.createElement('canvas');
    canvas.width = columns * cellW;
    canvas.height = Math.max(1, rows) * cellH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101418';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3f0e6';
    ctx.font = '600 30px "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

    const pieces = [];
    signs.forEach((sign, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      ctx.fillText(sign.text, col * cellW + cellW / 2, row * cellH + cellH / 2, cellW - 16);

      const plane = new THREE.PlaneGeometry(0.52, 0.17);
      const uv = plane.attributes.uv;
      const u0 = col / columns;
      const u1 = (col + 1) / columns;
      const v1 = 1 - row / rows;
      const v0 = 1 - (row + 1) / rows;
      for (let i = 0; i < uv.count; i += 1) {
        const u = uv.getX(i);
        const v = uv.getY(i);
        uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
      }
      const [nx, nz] = sign.normal;
      const yaw = nx > 0.5 ? Math.PI / 2 : nx < -0.5 ? -Math.PI / 2 : nz >= 0 ? 0 : Math.PI;
      plane.rotateY(yaw);
      plane.translate(sign.position[0] + nx * 0.012, sign.position[1], sign.position[2] + nz * 0.012);
      pieces.push(plane);
    });

    const merged = mergeGeometries(pieces, false);
    for (const piece of pieces) piece.dispose();
    if (!merged) continue;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, quality.anisotropy || 1);
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: false, toneMapped: false });
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `signs:${floor.id}`;
    signsGroup.add(mesh);
    signMaterials.push(material, texture);
    signGeometries.push(merged);
  }
  scene.add(signsGroup);

  // ---- Işıklar ----
  // Amaç: pencereden gelen sıcak güneş + soğuk gökyüzü dolgusu. Gölge akması
  // (shadow acne) zeminde "karıncalanma" gibi göründüğü için bias değerleri
  // normalBias ile birlikte daraltıldı; gölge kamerası binayı sıkı sarar.
  const ambient = new THREE.AmbientLight(0xe6edf5, quality.ambient ?? 0.5);
  scene.add(ambient);
  const hemi = new THREE.HemisphereLight(0xd5e4ff, 0x6a5340, 0.42);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  sun.position.set(17, 24, 12);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = quality.shadows;
  if (quality.shadows) {
    sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    const cam = sun.shadow.camera;
    cam.left = -24;
    cam.right = 24;
    cam.top = 24;
    cam.bottom = -24;
    cam.near = 2;
    cam.far = 70;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.02;
    cam.updateProjectionMatrix();
  }
  scene.add(sun);
  scene.add(sun.target);

  // Gölge düşürmeyen dolgu ışığı: güneşe ters yönden, iç mekânda siyah kalan
  // yüzeyleri açar (maliyeti yok: ışık başına tek geçiş, gölge yok).
  const fill = new THREE.DirectionalLight(0xc6dcff, 0.45);
  fill.position.set(-14, 10, -12);
  fill.target.position.set(0, 3.2, 4);
  scene.add(fill);
  scene.add(fill.target);

  // Nokta ışığı havuzu: yalnızca en yakın `count` ışık aktif
  const poolSize = Math.max(0, quality.lightPool || 0);
  const pool = [];
  for (let i = 0; i < poolSize; i += 1) {
    const light = new THREE.PointLight(0xffffff, 0, 8, 2);
    light.castShadow = false;
    scene.add(light);
    pool.push(light);
  }
  const sorted = [];
  let lastIndex = -1;

  function updateLights(playerPosition) {
    if (!poolSize) return;
    sorted.length = 0;
    for (let i = 0; i < world.lights.length; i += 1) {
      const light = world.lights[i];
      const dx = light.position[0] - playerPosition.x;
      const dy = light.position[1] - playerPosition.y;
      const dz = light.position[2] - playerPosition.z;
      sorted.push({ light, d2: dx * dx + dy * dy + dz * dz });
    }
    sorted.sort((a, b) => a.d2 - b.d2);
    let signature = 0;
    for (let i = 0; i < poolSize; i += 1) {
      const entry = sorted[i];
      const light = pool[i];
      if (!entry) {
        light.intensity = 0;
        continue;
      }
      light.position.set(entry.light.position[0], entry.light.position[1], entry.light.position[2]);
      light.color.setHex(entry.light.color);
      light.distance = entry.light.distance;
      light.intensity = entry.light.intensity * (quality.lightScale ?? 1);
      signature = (signature * 31 + Math.round(entry.d2)) | 0;
    }
    lastIndex = signature;
  }

  const fog = new THREE.FogExp2(0xb9c7d4, 0.004);
  scene.fog = fog;

  function dispose() {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.dispose();
    }
    for (const mesh of kitMeshes) mesh.dispose();
    // Varlık geometrileri kütüphaneye aittir → burada yalnız instance tamponu bırakılır.
    for (const mesh of assetMeshes) mesh.dispose();
    for (const g of kitGeometries) g.dispose();
    for (const g of signGeometries) g.dispose();
    for (const item of signMaterials) item.dispose && item.dispose();
    scene.remove(geometry);
    scene.remove(signsGroup);
    scene.remove(ambient);
    scene.remove(hemi);
    sun.shadow?.map?.dispose();
    scene.remove(sun);
    scene.remove(sun.target);
    scene.remove(fill);
    scene.remove(fill.target);
    for (const light of pool) scene.remove(light);
  }

  return {
    group: geometry,
    signs: signsGroup,
    sun,
    fill,
    ambient,
    hemi,
    pool,
    updateLights,
    dispose,
    drawCalls: meshes.length + signGeometries.length,
    instancing: {
      granularity: grouped.granularity,
      buckets: buckets.size,
      truncated: grouped.truncated,
      tintedInstances
    },
    instanceCount: world.parts.length,
    assets: {
      windows: assetStats.windows,
      furniture: assetStats.furniture,
      meshes: assetStats.meshes,
      triangles: Math.round(assetStats.triangles)
    },
    kit: {
      meshes: kitMeshes.length,
      placements: (world.kitPlacements || []).length,
      variants: kitGrouped.variantCount,
      granularity: kitGrouped.granularity,
      triangles: kitTriangles
    }
  };
}
