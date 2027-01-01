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
import { rgbOf } from './palette.js';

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

    humans.push({
      definition,
      root,
      contact,
      joints,
      headMesh,
      eyes,
      blinkPhase: 2.1 + ((definition.id.charCodeAt(0) % 7) * 0.83),
      blinkTimer: 0,
      walkPhase: 0,
      talking: 0,
      smile: definition.face?.smile ?? 0.2,
      state: 'idle'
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

  function update(dt, { talkId = null, playerPosition = null } = {}) {
    const snapshots = system.list();
    let anyWalking = false;
    for (const human of humans) {
      const snapshot = snapshots.find((entry) => entry.id === human.definition.id);
      if (!snapshot) continue;
      const { root, joints } = human;
      root.position.set(snapshot.x, snapshot.y, snapshot.z);
      root.rotation.y = snapshot.rotY;

      const walking = snapshot.state === 'walk';
      anyWalking = anyWalking || walking;
      human.state = snapshot.state;

      // Yürüyüş döngüsü
      if (walking) {
        human.walkPhase += dt * 7.4;
      } else {
        human.walkPhase += dt * 1.4;
      }
      const swing = walking ? Math.sin(human.walkPhase) * 0.55 : Math.sin(human.walkPhase) * 0.04;
      const swingAlt = walking ? Math.sin(human.walkPhase + Math.PI) * 0.55 : 0;
      const thighL = joints.get('thighLeft');
      const thighR = joints.get('thighRight');
      const shinL = joints.get('shinLeft');
      const shinR = joints.get('shinRight');
      const armL = joints.get('armLeft');
      const armR = joints.get('armRight');
      const foreL = joints.get('forearmLeft');
      const foreR = joints.get('forearmRight');
      if (thighL) thighL.rotation.x = swing;
      if (thighR) thighR.rotation.x = swingAlt;
      if (shinL) shinL.rotation.x = Math.max(0, -swing) * 0.9;
      if (shinR) shinR.rotation.x = Math.max(0, -swingAlt) * 0.9;
      if (armL) armL.rotation.x = swingAlt * 0.8;
      if (armR) armR.rotation.x = swing * 0.8;
      if (foreL) foreL.rotation.x = -0.2 - Math.max(0, swingAlt) * 0.5;
      if (foreR) foreR.rotation.x = -0.2 - Math.max(0, swing) * 0.5;
      // Ayak bileği: taban yere paralel kalsın (yürürken ayak havada süzülmez,
      // basış anında yere tam basar). Bilek açısı uyluk + baldır toplamının
      // tersidir; duruşta sıfırdır.
      const footL = joints.get('footLeft');
      const footR = joints.get('footRight');
      const shinAngleL = Math.max(0, -swing) * 0.9;
      const shinAngleR = Math.max(0, -swingAlt) * 0.9;
      if (footL) footL.rotation.x = -(swing + shinAngleL) * 0.85;
      if (footR) footR.rotation.x = -(swingAlt + shinAngleR) * 0.85;

      const torso = joints.get('torso');
      if (torso) {
        torso.rotation.x = walking ? 0.06 : Math.sin(human.walkPhase * 0.6) * 0.015;
        torso.rotation.z = walking ? Math.sin(human.walkPhase) * 0.03 : 0;
      }
      const headJoint = joints.get('head');
      if (headJoint) {
        headJoint.rotation.x = walking ? -0.03 : Math.sin(human.walkPhase * 0.4) * 0.02;
        headJoint.rotation.y = walking ? 0 : Math.sin(human.walkPhase * 0.23) * 0.08;
      }
      const hairJoint = joints.get('hair');
      if (hairJoint) {
        hairJoint.rotation.copy(headJoint ? headJoint.rotation : new THREE.Euler());
      }
      // Yere basma: en gergin bacağın bileği duruş yüksekliğinde kalacak şekilde
      // kök dikeyde kaydırılır (iki bacaklı basit IK). Bacak bükülünce ayak
      // havada süzülmez, gövde insan gibi hafifçe alçalır.
      if (thighL && thighR && shinL && shinR && footL && footR) {
        const drop = (thigh, shin, foot) => {
          const a = thigh.rotation.x;
          const b = shin.rotation.x;
          const upper = thigh.position.y - shin.position.y;
          const lower = shin.position.y - foot.position.y;
          return upper * Math.cos(a) + lower * Math.cos(a + b) - (upper + lower);
        };
        const offset = Math.max(drop(thighL, shinL, footL), drop(thighR, shinR, footR));
        if (offset < 0) {
          root.position.y += offset;
          // Temas gölgesi zeminde kalır (kök alçalsa da yere yapışık).
          human.contact.position.y = 0.012 - offset;
        } else {
          human.contact.position.y = 0.012;
        }
      }

      // Konuşma + ifade
      const isTalking = talkId === human.definition.id;
      human.talking += ((isTalking ? 1 : 0) - human.talking) * Math.min(1, dt * 8);
      let distance = null;
      if (playerPosition) {
        distance = Math.hypot(playerPosition.x - snapshot.x, playerPosition.z - snapshot.z);
      }
      if (isTalking && playerPosition) {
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
    update,
    dispose,
    stats: {
      npcs: humans.length,
      triangles: totalTris,
      morphTargets: HEAD_MORPH_NAMES.length
    }
  };
}
