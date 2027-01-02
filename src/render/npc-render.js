/**
 * NPC ÇİZİMİ — gövde segmentleri + morph target'lı kafa.
 *
 * Tasarım kararları:
 *   • Her NPC ~8.500 üçgen: 1.600 kafa (24 blendshape + dijital heykel) +
 *     anatomik gövde (elipsoid göğüs/kalça, konik uzuvlar, **ayrı parmaklar**,
 *     köprücük/diz kapağı, ayakkabı, saç stilleri).
 *   • Kafa yüzeyi r14'te heykel fırçalarından geçer; ince detay (dudak çizgisi,
 *     göz kapağı kıvrımı, nazolabial oluk, gözenek) **prosedürel normal map**
 *     olarak DataTexture ile verilir — ek dosya/indirme yok.
 *   • Kafa morph'ları `mesh.morphTargetInfluences` ile sürülür; konuşurken çene
 *     açılır, gülümseme/kaş/göz kısma ifadesi durum vektöründen gelir.
 *   • Göz kapağı ayrı mesh (hızlı kırpma animasyonu), göz akı + iris ayrı küre.
 *   • Yürüyüş: kalça/omuz salınımı + gövde sallanması; dururken nefes.
 *   • Zemin teması için yumuşak gölge diski; gövde malzemesi `npcBody` (sheen).
 *
 * Three.js gerektirir; saf mantık `src/game/npc-system.js` içinde.
 */

import * as THREE from 'three';
import { buildKitGeometry } from '../world/kit-geometry.js';
import { buildHeadGeometry, buildBodySegments, expressionWeights, HEAD_MORPH_NAMES } from '../world/npc-geometry.js';
import { sculptNormalMap } from '../world/npc-sculpt.js';
import { solveTwoBone, gaitFoot, distributeLookAt, lookAngles, groundHipOffset, IK_LIMITS } from '../world/ik.js';
import { rgbOf } from './palette.js';

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const normalizeAngle = (angle) => {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();

function mergeGeometryData(data) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  for (const group of data.groups) {
    const offset = positions.length / 3;
    for (let i = 0; i < group.positions.length; i += 1) positions.push(group.positions[i]);
    for (let i = 0; i < group.normals.length; i += 1) normals.push(group.normals[i]);
    for (let i = 0; i < group.colors.length; i += 1) colors.push(group.colors[i]);
    for (let i = 0; i < group.indices.length; i += 1) indices.push(group.indices[i] + offset);
  }
  return { positions, normals, colors, indices };
}

/**
 * KEMİK HİYERARŞİSİ (r15). r14'e kadar tüm eklem grupları `root`un **kardeşiydi**:
 * uyluğu döndürmek bacağı büküyordu ama baldır/ayak yerinde kalıyordu (eklem
 * gerçekten çalışmıyordu). Burada segmentler anatomik zincire bağlanır:
 *
 *   pelvis → torso → { head → hair, armL/R → forearmL/R }
 *   pelvis → thighL/R → shinL/R → footL/R
 *
 * Çocuk düğümün konumu, ebeveyn pivotuna göre yeniden yazılır (mesh'ler kendi
 * eklem uzayında kaldığı için geometri kaymaz).
 */
const BONE_PARENT = Object.freeze({
  torso: 'pelvis',
  head: 'torso',
  hair: 'head',
  armLeft: 'torso',
  forearmLeft: 'armLeft',
  armRight: 'torso',
  forearmRight: 'armRight',
  thighLeft: 'pelvis',
  shinLeft: 'thighLeft',
  footLeft: 'shinLeft',
  thighRight: 'pelvis',
  shinRight: 'thighRight',
  footRight: 'shinRight'
});

function rigify(root, joints) {
  const order = ['pelvis', 'torso', 'head', 'hair', 'armLeft', 'forearmLeft', 'armRight', 'forearmRight', 'thighLeft', 'shinLeft', 'footLeft', 'thighRight', 'shinRight', 'footRight'];
  for (const name of order) {
    const joint = joints.get(name);
    const parentName = BONE_PARENT[name];
    if (!joint || !parentName) continue;
    const parent = joints.get(parentName);
    if (!parent) continue;
    // Dünya konumu (root'a göre) → ebeveyne göre bağıl konum
    const world = joint.getWorldPosition(joint.position.clone());
    const parentWorld = parent.getWorldPosition(parent.position.clone());
    parent.add(joint);
    joint.position.copy(world.sub(parentWorld));
  }
  return root;
}

/** Eklem pivotlarından kemik uzunlukları (m). */
export function measureRig(joints) {
  const y = (name) => joints.get(name)?.position.y ?? 0;
  const hipY = y('thighLeft');
  const kneeY = y('shinLeft');
  const ankleY = y('footLeft');
  const shoulderY = y('armLeft');
  const elbowY = y('forearmLeft');
  return {
    hipY,
    kneeY,
    ankleY,
    shoulderY,
    elbowY,
    upper: hipY - kneeY,
    lower: kneeY - ankleY,
    armUpper: shoulderY - elbowY,
    // Ön kol ayrı eklem değil: uzunluk gövde geometrisinden türetilir
    // (npc-geometry: üst kol 0.185·h, ön kol 0.15·h → oran 0.15/0.185).
    armLower: (shoulderY - elbowY) * (0.15 / 0.185)
  };
}

function segmentGeometry(parts) {
  const data = buildKitGeometry(parts);
  const merged = mergeGeometryData(data);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(merged.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(merged.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(merged.colors, 3));
  geometry.setIndex(merged.indices);
  geometry.computeBoundingSphere();
  return { geometry, triCount: data.triCount };
}

function headGeometryFor(head) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(head.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(head.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(head.colors, 3));
  // Heykel normal map'i parametrik UV'ye oturur; teğetler de geometriden gelir
  // (three `tangent` özniteliği varsa TBN'i ondan kurar).
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(head.uvs, 2));
  geometry.setAttribute('tangent', new THREE.Float32BufferAttribute(head.tangents, 4));
  geometry.setIndex(head.indices);
  geometry.morphAttributes.position = head.morphTargets.map(
    (target) => new THREE.Float32BufferAttribute(target.deltas, 3)
  );
  geometry.morphTargetsRelative = true;
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Temas gölgesi: ayakların altında yumuşak koyu disk. Gerçek gölge kapalı
 * kalite ayarında da karakteri zemine "oturtur" (DataTexture, canvas gerekmez).
 */
function contactShadowTexture() {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const a = Math.max(0, 1 - d) ** 2;
      const i = (y * size + x) * 4;
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Heykel normal map'i (r14): tarayıcıda aynı üreticiden yeniden hesaplanır,
 * `DataTexture` olarak bir kez oluşturulur. U ekseninde tekrar (dikiş ensede),
 * V ekseninde kırpma; renk uzayı lineer (normal verisi).
 */
function sculptNormalTexture() {
  const map = sculptNormalMap();
  const texture = new THREE.DataTexture(map.data, map.width, map.height, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  texture.name = 'npc-sculpt-normal';
  return texture;
}

/** Kafa materyali: gövde malzemesinin normal map'li kopyası (tek örnek). */
function headMaterial(materials) {
  if (materials.materials?.npcHead) return materials.materials.npcHead;
  const base = materials.get('npcBody') || materials.get('kitSolid');
  const material = base.clone();
  material.name = 'npcHead';
  material.normalMap = sculptNormalTexture();
  material.normalScale = new THREE.Vector2(1, 1);
  material.roughness = 0.58;
  material.needsUpdate = true;
  materials.register?.('npcHead', material);
  return material;
}

/** Segment geometrileri ölçüye göre önbelleğe alınır (aynı boy NPC'ler paylaşır). */
function createSegmentCache(materials) {
  const cache = new Map();
  const material = materials.get('npcBody') || materials.get('kitSolid');
  return {
    get(parts, key) {
      if (cache.has(key)) return cache.get(key);
      const built = segmentGeometry(parts);
      const mesh = new THREE.Mesh(built.geometry, material);
      cache.set(key, { ...built, geometry: built.geometry, meshTemplate: mesh });
      return cache.get(key);
    },
    entries: () => [...cache.values()],
    dispose() {
      for (const entry of cache.values()) entry.geometry.dispose();
      cache.clear();
    }
  };
}

export function createNpcVisuals({ scene, materials, system, quality }) {
  const group = new THREE.Group();
  group.name = 'npcs';
  const segments = createSegmentCache(materials);
  const humans = [];
  const disposables = [];
  const shadowTexture = contactShadowTexture();
  const shadowGeometry = new THREE.PlaneGeometry(0.78, 0.78);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    color: 0x000000
  });
  disposables.push(shadowGeometry);
  let totalTris = 0;

  for (const definition of system.definitions) {
    const root = new THREE.Group();
    root.name = `npc:${definition.id}`;

    const contact = new THREE.Mesh(shadowGeometry, shadowMaterial);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.012;
    contact.renderOrder = 1;
    root.add(contact);

    // Kafa önce üretilir: saç/kep ölçüleri kafanın gerçek boyutlarından gelir.
    const head = buildHeadGeometry({
      skin: definition.colors.skin,
      hair: definition.colors.hair
    });
    const bodySegments = buildBodySegments({
      height: definition.height,
      girth: definition.girth,
      colors: definition.colors,
      hairStyle: definition.hairStyle || 'short',
      outfit: definition.outfit || {},
      headSize: head.dimensions
    });

    const joints = new Map();
    let headMesh = null;
    const eyes = { left: null, right: null, lids: [] };

    for (const segment of bodySegments) {
      const joint = new THREE.Group();
      joint.position.set(segment.pivot[0], segment.pivot[1], segment.pivot[2]);
      root.add(joint);
      joints.set(segment.name, joint);

      if (segment.name === 'head') {
        const geometry = headGeometryFor(head);
        headMesh = new THREE.Mesh(geometry, headMaterial(materials));
        headMesh.name = `head:${definition.id}`;
        headMesh.position.set(0, head.dimensions.height * 0.5, 0);
        headMesh.castShadow = Boolean(quality.shadows);
        headMesh.receiveShadow = false;
        joint.add(headMesh);
        disposables.push(geometry);
        totalTris += head.triCount;

        // Gözler: ak + iris + göz kapağı
        const eyeRadius = head.dimensions.width * 0.072;
        eyes.radius = eyeRadius;
        const eyeZ = head.dimensions.depth * 0.42;
        const eyeX = head.dimensions.width * 0.175;
        const eyeY = head.dimensions.height * 0.545;
        for (const side of [-1, 1]) {
          const scleraGeo = new THREE.SphereGeometry(eyeRadius, 10, 8);
          const sclera = new THREE.Mesh(scleraGeo, materials.get('paper'));
          sclera.position.set(side * eyeX, eyeY, eyeZ);
          joint.add(sclera);
          disposables.push(scleraGeo);

          const irisGeo = new THREE.SphereGeometry(eyeRadius * 0.52, 8, 6);
          const iris = new THREE.Mesh(irisGeo, materials.get('black'));
          iris.position.set(side * eyeX, eyeY, eyeZ + eyeRadius * 0.62);
          joint.add(iris);
          disposables.push(irisGeo);

          // Göz kapağı: yuvarlatılmış kapak (kutu değil) — kırpma sırasında
          // göz küresini örter, açıkken üst kapak kıvrımı gibi durur.
          const lidGeo = new THREE.SphereGeometry(eyeRadius * 1.14, 12, 8);
          lidGeo.scale(1, 0.5, 1);
          const lidMat = materials.get('npcBody') || materials.get('kitSolid');
          const lid = new THREE.Mesh(lidGeo, lidMat);
          // Kapak rengi NPC'nin kendi ten renginden gelir (sabit ten rengi yok).
          const skinRgb = rgbOf(definition.colors?.skin || 'skin');
          const lidColor = new THREE.Color(skinRgb[0], skinRgb[1], skinRgb[2]).multiplyScalar(0.94);
          const colors = new Float32Array(lidGeo.attributes.position.count * 3);
          for (let i = 0; i < colors.length; i += 3) {
            colors[i] = lidColor.r;
            colors[i + 1] = lidColor.g;
            colors[i + 2] = lidColor.b;
          }
          lidGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
          lid.position.set(side * eyeX, eyeY + eyeRadius * 0.66, eyeZ + eyeRadius * 0.12);
          lid.rotation.x = -0.28;
          lid.userData.baseY = lid.position.y;
          joint.add(lid);
          disposables.push(lidGeo);
          eyes.lids.push(lid);
          if (side < 0) eyes.left = sclera;
          else eyes.right = sclera;
        }
        continue;
      }

      if (!segment.parts.length) continue;
      const key = `${definition.id}:${segment.name}`;
      const built = segments.get(segment.parts, key);
      const mesh = new THREE.Mesh(built.geometry, materials.get('npcBody') || materials.get('kitSolid'));
      mesh.castShadow = Boolean(quality.shadows);
      mesh.receiveShadow = false;
      joint.add(mesh);
      totalTris += built.triCount;
    }

    // Ölçüler MUTLAK pivotlardan alınır → hiyerarşiden ÖNCE.
    const rig = measureRig(joints);
    rigify(root, joints);
    // Kalça inişi (groundHipOffset) kökü değil PELVIS'i indirir: kök inseydi
    // ayaklar da toprağa gömülürdü.
    const pelvis = joints.get('pelvis');
    const pelvisBaseY = pelvis ? pelvis.position.y : 0;

    humans.push({
      definition,
      root,
      contact,
      joints,
      rig,
      pelvis,
      pelvisBaseY,
      headMesh,
      eyes,
      blinkPhase: 2.1 + ((definition.id.charCodeAt(0) % 7) * 0.83),
      blinkTimer: 0,
      walkPhase: 0,
      lastX: null,
      lastZ: null,
      rotY: null,
      talking: 0,
      smile: definition.face?.smile ?? 0.2,
      state: 'idle',
      // r22 — kot karışımı: 0 = ayakta, 1 = tam oturuyor/yatıyor. Geçişler
      // yumuşatılır; aksi hâlde sandalyeye ışınlanmış gibi görünür.
      sitMix: 0,
      lieMix: 0,
      seat: null
    });
    group.add(root);
  }

  group.position.set(0, 0, 0);
  scene.add(group);

  function applyExpression(human, time, talking, playerDistance) {
    const head = human.headMesh;
    if (!head || !head.morphTargetInfluences) return;
    const near = playerDistance !== null && playerDistance < 3.2;
    const weights = expressionWeights({
      talking: talking > 0.5,
      smile: near ? human.smile : human.smile * 0.4,
      brow: talking > 0.5 ? 0.35 : near ? 0.5 : 0,
      blink: human.blinkTimer > 0 ? 1 : 0,
      squint: human.definition.face?.eye > 1 ? 0.2 : 0,
      time
    });
    for (let i = 0; i < HEAD_MORPH_NAMES.length; i += 1) {
      const name = HEAD_MORPH_NAMES[i];
      const target = weights[name] || 0;
      const current = head.morphTargetInfluences[i] || 0;
      head.morphTargetInfluences[i] = current + (target - current) * 0.35;
    }
  }

  /**
   * KOT — OTURMA VE YATMA (r22).
   *
   * Simülasyon yalnız "oturuyor" der; gövdeyi burada kurulur. Kalça, koltuğun
   * yüzey yüksekliğine iner; uyluk yatay, baldır dikey kırılır, ayak yere basar.
   * Yatakta ise **pelvis** −90° döner: gövde, bacaklar ve baş aynı düzlemde
   * yatağa yayılır; temas gölgesi kapanır (gövde havada değil, yatakta).
   *
   * Geçişler `sitMix`/`lieMix` ile yumuşatılır: sandalyeye oturmak ~0.3 s sürer,
   * ışınlanma yok. Ayakta dururken hiçbir şey değiştirilmez (IK sonucu korunur).
   */
  function applyPose(human, joints, { walking = false } = {}) {
    const sit = human.sitMix;
    const lie = human.lieMix;
    const seat = human.seat;
    const pelvis = human.pelvis;
    const mixTo = (joint, target, mix) => {
      if (joint) joint.rotation.x += (target - joint.rotation.x) * mix;
    };

    if (!seat || (sit < 0.002 && lie < 0.002)) {
      if (pelvis) pelvis.rotation.x = 0;
      human.contact.visible = true;
      return;
    }

    const thighL = joints.get('thighLeft');
    const thighR = joints.get('thighRight');
    const shinL = joints.get('shinLeft');
    const shinR = joints.get('shinRight');
    const footL = joints.get('footLeft');
    const footR = joints.get('footRight');
    const armL = joints.get('armLeft');
    const armR = joints.get('armRight');
    const foreL = joints.get('forearmLeft');
    const foreR = joints.get('forearmRight');
    const torso = joints.get('torso');

    if (pelvis) {
      // Yatarken gövde yatağa yayılır; otururken kalça koltuk yüksekliğinde.
      const hipY = lie > sit ? seat.y + 0.13 : seat.y + 0.035;
      const hipMix = walking ? 0 : Math.max(sit, lie);
      pelvis.position.y += (hipY - pelvis.position.y) * hipMix;
      pelvis.rotation.x = -Math.PI / 2 * lie;
    }

    // Bacaklar
    const sitting = sit >= lie;
    if (sitting) {
      mixTo(thighL, -1.48, sit);
      mixTo(thighR, -1.48, sit);
      mixTo(shinL, 1.46, sit);
      mixTo(shinR, 1.46, sit);
      mixTo(footL, -0.02, sit);
      mixTo(footR, -0.02, sit);
      // Eller uyluk üstünde
      mixTo(armL, -0.42, sit);
      mixTo(armR, -0.42, sit);
      mixTo(foreL, -0.62, sit);
      mixTo(foreR, -0.62, sit);
      if (torso) torso.rotation.x += (0.06 - torso.rotation.x) * sit;
    } else {
      // Sırtüstü: bacaklar düz, kollar gövde yanında
      mixTo(thighL, 0.04, lie);
      mixTo(thighR, 0.04, lie);
      mixTo(shinL, 0.08, lie);
      mixTo(shinR, 0.08, lie);
      mixTo(footL, 0, lie);
      mixTo(footR, 0, lie);
      mixTo(armL, 0.12, lie);
      mixTo(armR, 0.12, lie);
      mixTo(foreL, 0, lie);
      mixTo(foreR, 0, lie);
      if (torso) torso.rotation.x += (0 - torso.rotation.x) * lie;
    }

    // Temas gölgesi: yatan gövdenin altında disk görünmez.
    human.contact.visible = lie < 0.5;
  }

  function update(dt, { talkId = null, playerPosition = null } = {}) {
    const snapshots = system.list();
    let anyWalking = false;
    for (const human of humans) {
      const snapshot = snapshots.find((entry) => entry.id === human.definition.id);
      if (!snapshot) continue;
      const { root, joints } = human;
      // --- KOT (r22): oturan/yatan gövde sandalyeye/yatağa taşınır ------------
      // Simülasyon konumu mobilyanın dışındaki boş noktadır; gövde burada, çizim
      // katmanında koltuğa oturur. Yürürken hedef anında izlenir (kayma yok),
      // otururken ~0.3 s'lik yumuşak geçişle taşınır.
      const seat = snapshot.seat || null;
      const seatPose = snapshot.pose === 'sit' || snapshot.pose === 'lie' ? snapshot.pose : 'stand';
      const sitTarget = seatPose === 'sit' && seat ? 1 : 0;
      const lieTarget = seatPose === 'lie' && seat ? 1 : 0;
      const poseStep = dt * 3.4;
      human.sitMix += clamp(sitTarget - human.sitMix, -poseStep, poseStep);
      human.lieMix += clamp(lieTarget - human.lieMix, -poseStep, poseStep);
      human.seat = seat;
      const seated = Boolean(seat) && (sitTarget || lieTarget);
      if (seated) {
        if (human.seatX === undefined || human.lastSeatId !== snapshot.seatId) {
          human.seatX = root.position.x;
          human.seatZ = root.position.z;
          human.lastSeatId = snapshot.seatId;
        }
        const blend = Math.min(1, Math.max(human.sitMix, human.lieMix) * 1.25);
        root.position.set(
          human.seatX + (seat.x - human.seatX) * blend,
          snapshot.y,
          human.seatZ + (seat.z - human.seatZ) * blend
        );
      } else {
        root.position.set(snapshot.x, snapshot.y, snapshot.z);
        human.seatX = snapshot.x;
        human.seatZ = snapshot.z;
        human.lastSeatId = null;
      }
      // Yön yumuşatması (r15): `npc-system` rotY'yi anında atıyordu; 180°'lik bir
      // dönüş tek karede gövdeyi sıçratıyor, yerdeki ayakları da ~0.3 m savuruyordu.
      // Açısal hız π rad/s (180°/s) ile sınırlanır → dönüş ~1 s, ayak kayması
      // kare başına ≤ 3 cm. Bacaklar yalnız sagittal düzlemde döndüğü için ayak
      // dönüşe karşı bükülemez; kalan kayma gerçek bir insanın "adım dönüşü"dür.
      const yawTarget = seated && seat && Math.max(human.sitMix, human.lieMix) > 0.55 ? seat.rotY : snapshot.rotY || 0;
      if (human.rotY === null || !Number.isFinite(human.rotY)) {
        human.rotY = yawTarget;
      } else {
        const delta = normalizeAngle(yawTarget - human.rotY);
        const maxStep = IK_LIMITS.turnRate * dt;
        human.rotY = normalizeAngle(human.rotY + clamp(delta, -maxStep, maxStep));
      }
      root.rotation.y = human.rotY;

      const walking = snapshot.state === 'walk';
      anyWalking = anyWalking || walking;
      human.state = snapshot.state;

      // Yürüyüş döngüsü: faz KAT EDİLEN MESAFEYE bağlı (r15). Bir basış fazı
      // (π rad) tam olarak `stride` kadar yol alır → basan ayak dünyada durur,
      // kayma olmaz. Hız sabit bir omega ile değil, gerçek yer değiştirmeyle sürülür;
      // NPC yavaşlarsa adım da yavaşlar.
      const strideLength = IK_LIMITS.stride;
      if (walking) {
        const dx = human.lastX === null ? 0 : snapshot.x - human.lastX;
        const dz = human.lastZ === null ? 0 : snapshot.z - human.lastZ;
        const moved = Math.hypot(dx, dz);
        human.walkPhase += (Math.min(moved, 0.5) / strideLength) * Math.PI;
        human.lastX = snapshot.x;
        human.lastZ = snapshot.z;
      } else {
        human.walkPhase += dt * 1.4;
        human.lastX = snapshot.x;
        human.lastZ = snapshot.z;
      }
      if (!Number.isFinite(human.walkPhase)) human.walkPhase = 0;
      human.walkPhase %= Math.PI * 2;

      // --- TERS KİNEMATİK (r15) ---------------------------------------------
      // Bacaklar **ayak hedeflerine** çözülür; ayak basış fazında yerde kalır
      // (gövdeye göre sabit hızla geriye kayar → kayma yok), salınımda yay çizer.
      // Kalça yüksekliği, basan ayağın yere değmesi için iki turda çözülür.
      const rig = human.rig;
      const thighL = joints.get('thighLeft');
      const thighR = joints.get('thighRight');
      const shinL = joints.get('shinLeft');
      const shinR = joints.get('shinRight');
      const footL = joints.get('footLeft');
      const footR = joints.get('footRight');
      const armL = joints.get('armLeft');
      const armR = joints.get('armRight');
      const foreL = joints.get('forearmLeft');
      const foreR = joints.get('forearmRight');

      let hipDrop = 0; // pelvis'in inişi — kollar da aynı kadar iner
      if (rig && thighL && thighR && shinL && shinR && footL && footR) {
        const stride = walking ? IK_LIMITS.stride : 0.1;
        const lift = walking ? IK_LIMITS.lift : 0.012;
        const phaseL = human.walkPhase;
        const phaseR = human.walkPhase + Math.PI;
        const feet = [
          walking ? gaitFoot({ phase: phaseL, stride, lift, ankleHeight: rig.ankleY }) : { y: rig.ankleY, z: 0.03, planted: true, weight: 1 },
          walking ? gaitFoot({ phase: phaseR, stride, lift, ankleHeight: rig.ankleY }) : { y: rig.ankleY, z: 0.03, planted: true, weight: 1 }
        ];

        // Kalça yüksekliği: adım açısı büyükse bacak yetişmez → **pelvis**,
        // hedeflere yetecek kadar alçalır (insan kalçası gibi iner); kök yerinde
        // kalır, böylece ayaklar yere gömülmez.
        const drop = -groundHipOffset({
          hipY: rig.hipY,
          legs: feet.map((target) => ({ upper: rig.upper, lower: rig.lower, target }))
        });
        hipDrop = drop;
        if (human.pelvis) human.pelvis.position.y = human.pelvisBaseY - drop;
        // Çözüm: hedefler ayak bileği konumları (diz ÖNE kırılır).
        // Eklem açıları pelvis'e GÖRE olduğu için kalça yüksekliği pelvis indikten
        // sonraki değerdir.
        const hipY = rig.hipY - drop;
        const solved = feet.map((foot) =>
          solveTwoBone({
            root: { y: hipY, z: 0 },
            target: foot,
            upper: rig.upper,
            lower: rig.lower,
            bendSign: -1
          })
        );
        // Kemik zinciri: uyluk ve baldır açıları (baldır, uyluğa GÖRE).
        thighL.rotation.x = solved[0].thigh;
        shinL.rotation.x = clamp(solved[0].shin, -IK_LIMITS.maxJointBend, IK_LIMITS.maxJointBend);
        thighR.rotation.x = solved[1].thigh;
        shinR.rotation.x = clamp(solved[1].shin, -IK_LIMITS.maxJointBend, IK_LIMITS.maxJointBend);

        // Ayak bileği: taban yere paralel kalsın; salınımda burun hafif kalkar.
        const ankle = (foot, index) => {
          if (!foot) return;
          const total = solved[index].thigh + solved[index].shin;
          const toeLift = feet[index].planted ? 0 : 0.28;
          const compensation = clamp(-total + toeLift, -IK_LIMITS.maxAnkleCompensation, IK_LIMITS.maxAnkleCompensation);
          foot.rotation.x = compensation;
        };
        ankle(footL, 0);
        ankle(footR, 1);

        // Kök sabit: zemin teması kökün altında kalır (kök inseydi ayak gömülürdü).
        root.position.y = snapshot.y;
        human.contact.position.y = 0.012;
      }

      // --- KOLLAR: iki kemikli IK, el hedefleri yürüyüşte ters salınım ---
      if (rig && armL && armR && foreL && foreR) {
        // Kol-bacak karşıtlığı: sol ayak faz 0'da ÖNDE (z = +stride/2) → sol kol
        // GERİDE olmalı. `cos` bu eşleşmeyi verir; `sin` kolları çeyrek faz
        // kaydırıyordu (iki kol birden öne savruluyordu).
        const swingArm = walking ? Math.cos(human.walkPhase) * 0.26 : Math.sin(human.walkPhase * 0.6) * 0.015;
        // Omuz da pelvis ile birlikte indiği için hedefler aynı kadar kaydırılır.
        const targets = [
          { y: rig.elbowY - 0.2 - hipDrop, z: walking ? -swingArm : 0.03 },
          { y: rig.elbowY - 0.2 - hipDrop, z: walking ? swingArm : 0.03 }
        ];
        const arms = [armL, armR];
        const forearms = [foreL, foreR];
        for (let i = 0; i < 2; i += 1) {
          const result = solveTwoBone({
            root: { y: rig.shoulderY - hipDrop, z: 0 },
            target: targets[i],
            upper: rig.armUpper,
            lower: rig.armLower,
            bendSign: 1 // dirsek arkaya kırılır
          });
          arms[i].rotation.x = result.thigh;
          forearms[i].rotation.x = clamp(result.shin, -IK_LIMITS.maxJointBend, IK_LIMITS.maxJointBend);
        }
      }

      const torso = joints.get('torso');
      if (torso) {
        torso.rotation.x = walking ? 0.06 : Math.sin(human.walkPhase * 0.6) * 0.015;
        torso.rotation.z = walking ? Math.sin(human.walkPhase) * 0.03 : 0;
      }

      // --- BAKIŞ IK: oyuncuya dönüş boyun + kafa arasında paylaşılır ---
      const headJoint = joints.get('head');
      if (headJoint) {
        let yaw = 0;
        let pitch = walking ? -0.03 : Math.sin(human.walkPhase * 0.4) * 0.02;
        if (playerPosition && rig) {
          const eyeY = rig.hipY + 0.62;
          const headY = root.position.y + eyeY;
          const angles = lookAngles(
            { x: snapshot.x, y: headY, z: snapshot.z },
            { x: playerPosition.x, y: playerPosition.y + 1.62, z: playerPosition.z }
          );
          const distance = Math.hypot(playerPosition.x - snapshot.x, playerPosition.z - snapshot.z);
          // Yalnız yakınken bak (uzaktaki oyuncuya kafa çevirmek doğal değil).
          const interest = clamp((6 - distance) / 2.5, 0, 1);
          // Görsel gövde yumuşatılmış `rotY` ile dönüyor; bakış da ona göre.
          const localYaw = normalizeAngle(angles.yaw - human.rotY);
          yaw = localYaw * interest;
          pitch = clamp(angles.pitch * interest, -IK_LIMITS.headPitch, IK_LIMITS.headPitch);
        }
        const distributed = distributeLookAt({ yaw, pitch });
        headJoint.rotation.y = distributed.head.yaw;
        headJoint.rotation.x = distributed.head.pitch;
        if (torso) torso.rotation.y = distributed.neck.yaw * 0.6;
        // Saç kafa ekleminin ÇOCUĞU: ek dönüş yazılmaz (çift dönüş olurdu).
        const hairJoint = joints.get('hair');
        if (hairJoint) hairJoint.rotation.set(0, 0, 0);
      }

      // --- KOT UYGULAMASI: oturma / yatma -----------------------------------
      applyPose(human, joints, { walking });

      // Konuşma + ifade
      const isTalking = talkId === human.definition.id;
      human.talking += ((isTalking ? 1 : 0) - human.talking) * Math.min(1, dt * 8);
      let distance = null;
      if (playerPosition) {
        distance = Math.hypot(playerPosition.x - snapshot.x, playerPosition.z - snapshot.z);
      }
      if (isTalking && playerPosition && !seated) {
        root.rotation.y = Math.atan2(playerPosition.x - snapshot.x, playerPosition.z - snapshot.z);
      }

      // Göz kırpma: deterministik aralık + konuşurken daha sık
      human.blinkTimer -= dt;
      if (human.blinkTimer < -0.15) {
        const period = isTalking ? 3.2 : 4.6;
        human.blinkTimer = period;
      }
      const blinkAmount = human.blinkTimer > 0 ? 0 : Math.max(0, 1 - Math.abs(human.blinkTimer + 0.075) / 0.075);
      for (const lid of human.eyes.lids) {
        // Kırpma: kapak aşağı iner ve dikey olarak büyür (göz kapanır).
        lid.position.y = lid.userData.baseY - blinkAmount * (human.eyes.radius || 0.014) * 1.9;
      }

      applyExpression(human, human.walkPhase, human.talking, distance);
    }
    return { anyWalking };
  }

  function dispose() {
    scene.remove(group);
    for (const human of humans) human.root.removeFromParent();
    humans.length = 0;
    for (const geometry of disposables) geometry.dispose();
    disposables.length = 0;
    shadowTexture.dispose();
    shadowMaterial.dispose();
    segments.dispose();
  }

  return {
    group,
    humans,
    update,
    dispose,
    stats: {
      npcs: humans.length,
      triangles: totalTris,
      morphTargets: HEAD_MORPH_NAMES.length
    }
  };
}
