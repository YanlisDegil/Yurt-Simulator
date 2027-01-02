/**
 * PARÇACIK SİSTEMİ (r19) — toz, buhar, kar.
 *
 * Tasarım ilkeleri:
 *   • **Saf çekirdek**: `stepParticles` DOM/THREE bilmez → Node'da deterministik
 *     test edilir (`tests/unit/particles.test.mjs`). Three sarmalayıcısı yalnız
 *     `Points` nesnelerini ve arabellek kopyasını yönetir.
 *   • **Bütçe**: parçacık sayısı kalite profiline bağlı (düşük 0 = hiç yok).
 *     Her tür ayrı `Points` nesnesi (boyut/karışım modu türe göre değişir).
 *   • **Özel shader YOK**: `PointsMaterial` + `vertexColors` + yumuşak daire
 *     sprite. Sönümleme renkle yapılır: toz/buhar toplamalı karışımda siyaha,
 *     kar normal karışımda gökyüzü rengine çekilir → GPU doğrulanamasa bile
 *     bozulma riski düşük (derleme hatası ihtimali olan shader yok).
 *   • **Deterministik**: aynı tohum → aynı ilk kare (test/ekran görüntüsü tekrarı).
 *
 * Emitter kaynakları dünyadan türetilir, uydurulmaz:
 *   toz   → `plan.windows` (pencere içi, güneş huzmesi)
 *   buhar → `world.kitPlacements` içindeki `waterDispenser` (sebil)
 *   kar   → `plan.site` avlusu (31 Aralık — mevsim)
 */

const TAU = Math.PI * 2;

/** Profil başına toplam parçacık bütçesi. */
export const PARTICLE_BUDGET = Object.freeze({ low: 0, medium: 220, high: 420 });

/** Tür başına bütçe payı ve görsel parametreler. */
export const PARTICLE_KINDS = Object.freeze({
  dust: { share: 0.45, size: 0.035, color: [1.0, 0.94, 0.82], blending: 'additive', speed: 0.06, life: [5, 11] },
  steam: { share: 0.2, size: 0.085, color: [0.95, 0.96, 0.98], blending: 'additive', speed: 0.5, life: [1.4, 2.4] },
  snow: { share: 0.35, size: 0.055, color: [0.98, 0.99, 1.0], blending: 'normal', speed: 0.9, life: [6, 12] }
});

/** 32-bit LCG — deterministik parçacık rastgeleliği. */
export function createRandom(seed) {
  let value = seed >>> 0 || 1;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function boxEmitter(min, max) {
  return { min, max };
}

/**
 * Dünyadan emitter listesi üretir (deterministik, sıra: toz → buhar → kar).
 * @returns {Array<{kind: string, box: {min:number[], max:number[]}, count: number}>}
 */
export function planEmitters({ plan, world, budget = PARTICLE_BUDGET.medium, seed = 90210 }) {
  if (!budget || budget <= 0) return [];
  const emitters = [];

  // --- toz: pencereden gelen ışık huzmesinde yüzen zerreler ------------------
  const windows = (plan?.windows || []).filter((w) => w?.center);
  const dustCount = Math.max(0, Math.round(budget * PARTICLE_KINDS.dust.share));
  // Zerrecikleri binaya yay: her pencerede 3 zerre → kaç pencere gerekiyorsa o kadar.
  const wanted = Math.min(windows.length, Math.max(1, Math.round(dustCount / 3)));
  const dustWindows = [];
  const step = wanted ? windows.length / wanted : 1;
  for (let i = 0; i < wanted; i += 1) dustWindows.push(windows[Math.floor(i * step)]);
  const perWindow = dustWindows.length ? Math.max(1, Math.floor(dustCount / dustWindows.length)) : 0;
  for (const window of dustWindows) {
    if (!window?.center) continue;
    const floor = (plan.floorsById?.get?.(window.floorId) ?? plan.floors?.find((f) => f.id === window.floorId));
    const base = floor?.elevation ?? 0;
    const cx = window.center.x + window.normal.x * 0.35;
    const cz = window.center.z + window.normal.z * 0.35;
    const cy = base + (window.sill ?? 0.9) + (window.height ?? 1.7) * 0.5;
    emitters.push({
      kind: 'dust',
      count: perWindow,
      box: boxEmitter(
        [cx - Math.abs(window.normal.z) * 1.0 - Math.abs(window.normal.x) * 0.35, cy - 0.55, cz - Math.abs(window.normal.x) * 1.0 - Math.abs(window.normal.z) * 0.35],
        [cx + Math.abs(window.normal.z) * 1.0 + Math.abs(window.normal.x) * 0.35, cy + 0.6, cz + Math.abs(window.normal.x) * 1.0 + Math.abs(window.normal.z) * 0.35]
      )
    });
  }

  // --- buhar: sebillerin ağzından -------------------------------------------
  const dispensers = (world?.kitPlacements || []).filter((p) => p.type === 'waterDispenser');
  const steamCount = Math.max(0, Math.round(budget * PARTICLE_KINDS.steam.share));
  const perDispenser = dispensers.length ? Math.max(1, Math.round(steamCount / dispensers.length)) : 0;
  for (const dispenser of dispensers) {
    const top = dispenser.elevation + (dispenser.lift || 0) + (dispenser.h || 1.05) + 0.02;
    emitters.push({
      kind: 'steam',
      count: perDispenser,
      box: boxEmitter(
        [dispenser.x - 0.12, top, dispenser.z - 0.12],
        [dispenser.x + 0.12, top + 0.35, dispenser.z + 0.12]
      )
    });
  }

  // --- kar: avluda (31 Aralık) ----------------------------------------------
  const site = plan?.site;
  const snowCount = Math.max(0, Math.round(budget * PARTICLE_KINDS.snow.share));
  if (site && snowCount > 0) {
    emitters.push({
      kind: 'snow',
      count: snowCount,
      box: boxEmitter(
        [site.xMin - 5, 0.05, site.zMin - 3],
        [site.xMax + 5, 13.5, site.zMax + 7]
      )
    });
  }
  return emitters.filter((emitter) => emitter.count > 0);
}

/**
 * Emitter listesinden parçacık arabellekleri üretir.
 * @returns {{buffers: Array, total: number, seed: number}}
 */
export function createParticleBuffers(emitters, seed = 1337) {
  const buffers = [];
  let total = 0;
  let emitterIndex = 0;
  for (const emitter of emitters) {
    const spec = PARTICLE_KINDS[emitter.kind];
    const count = emitter.count;
    const pos = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const age = new Float32Array(count);
    const life = new Float32Array(count);
    const phase = new Float32Array(count);
    const { min, max } = emitter.box;
    // Tohum emitter sırasına bağlı: aynı dünya + aynı tohum → aynı kare.
    const local = createRandom(seed + emitterIndex * 7919);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = min[0] + local() * (max[0] - min[0]);
      pos[i * 3 + 1] = min[1] + local() * (max[1] - min[1]);
      pos[i * 3 + 2] = min[2] + local() * (max[2] - min[2]);
      vel[i * 3] = (local() - 0.5) * 0.12;
      vel[i * 3 + 1] = spec.speed * (0.6 + local() * 0.8);
      vel[i * 3 + 2] = (local() - 0.5) * 0.12;
      age[i] = local() * spec.life[1];
      life[i] = spec.life[0] + local() * (spec.life[1] - spec.life[0]);
      phase[i] = local() * TAU;
      color[i * 3] = spec.color[0];
      color[i * 3 + 1] = spec.color[1];
      color[i * 3 + 2] = spec.color[2];
    }
    buffers.push({
      kind: emitter.kind,
      spec,
      box: emitter.box,
      count,
      pos,
      color,
      vel,
      age,
      life,
      phase,
      fade: new Float32Array(count),
      // Yeniden doğuşlar da deterministik: aynı sıra + aynı dt → aynı kare.
      rng: createRandom(seed + emitterIndex * 104729 + 17)
    });
    total += count;
    emitterIndex += 1;
  }
  return { buffers, total, seed };
}

/** Gökyüzü/sis rengi — karın sönümleme rengi (normal karışımda "kaybolur"). */
export const FADE_TO = Object.freeze([0.725, 0.78, 0.83]);

/**
 * Bir adım ilerletir (saf; THREE yok). `dt` saniye.
 * Sönümleme: `fade` alanı 0 (taze) → 1 (ölmek üzere); renk buna göre kısılır.
 */
export function stepParticles(state, dt) {
  const step = Math.min(Math.max(dt, 0), 0.1); // kare atlamalarında sıçrama olmasın
  for (const buffer of state.buffers) {
    const { count, pos, color, vel, age, life, phase, spec, box, fade, rng } = buffer;
    const { min, max } = box;
    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      age[i] += step;
      if (age[i] >= life[i] || pos[i3 + 1] < min[1] - 0.6) {
        // Yeniden doğ (deterministik sıra): türe göre kutunun içinde
        pos[i3] = min[0] + rng() * (max[0] - min[0]);
        pos[i3 + 1] = spec.speed > 0.4 ? min[1] + rng() * 0.2 : min[1] + rng() * (max[1] - min[1]);
        pos[i3 + 2] = min[2] + rng() * (max[2] - min[2]);
        age[i] = 0;
        fade[i] = 0;
      }
      const sway = Math.sin(age[i] * 1.7 + phase[i]) * (spec.speed > 0.4 ? 0.02 : 0.12);
      pos[i3] += (vel[i3] + sway) * step;
      pos[i3 + 1] += vel[i3 + 1] * step;
      pos[i3 + 2] += (vel[i3 + 2] - sway * 0.6) * step;

      if (buffer.kind === 'snow') {
        // Kar zemine inince yukarıdan yeniden doğar (hacim: kutu).
        if (pos[i3 + 1] < min[1]) {
          pos[i3 + 1] = max[1];
          age[i] = 0;
        }
      } else {
        // Toz/buhar emitter hacminden kaçmaz: sınırda yumuşak geri dönüş.
        for (let axis = 0; axis < 3; axis += 1) {
          const a3 = i3 + axis;
          const lo = min[axis] - (axis === 1 ? 0 : 0.25);
          const hi = max[axis] + (axis === 1 ? 0.25 : 0.25);
          if (pos[a3] < lo) {
            pos[a3] = lo;
            vel[a3] = Math.abs(vel[a3]);
          } else if (pos[a3] > hi) {
            pos[a3] = hi;
            // Buhar yukarıda birikmesin: tepe noktasında yaşlanıp söner.
            vel[a3] = buffer.kind === 'steam' && axis === 1 ? -Math.abs(vel[a3]) * 0.2 : -Math.abs(vel[a3]);
            if (buffer.kind === 'steam' && axis === 1) age[i] = Math.max(age[i], life[i] * 0.85);
          }
        }
      }
      fade[i] = Math.min(1, age[i] / life[i]);
      // Sönümleme: toz/buhar siyaha (toplamalı → kaybolur), kar gökyüzüne.
      const t = fade[i];
      if (buffer.kind === 'snow') {
        color[i3] = spec.color[0] + (FADE_TO[0] - spec.color[0]) * t;
        color[i3 + 1] = spec.color[1] + (FADE_TO[1] - spec.color[1]) * t;
        color[i3 + 2] = spec.color[2] + (FADE_TO[2] - spec.color[2]) * t;
      } else {
        const visible = Math.sin(Math.PI * Math.min(1, t)) ** 0.7; // yumuşak giriş/çıkış
        color[i3] = spec.color[0] * visible;
        color[i3 + 1] = spec.color[1] * visible;
        color[i3 + 2] = spec.color[2] * visible;
      }
    }
  }
  return state;
}

/** Yumuşak daire sprite (canvas) — `PointsMaterial.map`. */
function createSpriteTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Three.js sarmalayıcısı. `update(dt)` her karede çağrılır (oyun çalışırken).
 * @returns {{update:Function, dispose:Function, stats:Function, objects:Array}}
 */
export function createParticleSystem({ scene, plan, world, quality, seed = 1337, THREE: threeModule } = {}) {
  const THREE = threeModule;
  const budget = quality?.particles ?? PARTICLE_BUDGET.medium;
  const emitters = planEmitters({ plan, world, budget, seed: seed + 31 });
  const state = createParticleBuffers(emitters, seed);
  if (!state.total) {
    return { update() {}, dispose() {}, stats: () => ({ total: 0, kinds: {} }), objects: [] };
  }
  const sprite = createSpriteTexture(THREE);
  const objects = [];
  for (const buffer of state.buffers) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(buffer.pos, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(buffer.color, 3));
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 2; // parçacıklar kutudan taşabilir
    const material = new THREE.PointsMaterial({
      size: buffer.spec.size,
      map: sprite,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: true,
      opacity: 0.9,
      blending: buffer.spec.blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const points = new THREE.Points(geometry, material);
    points.name = `particles:${buffer.kind}`;
    points.frustumCulled = true;
    points.renderOrder = 4;
    scene?.add(points);
    objects.push({ points, geometry, material, buffer });
  }

  const kinds = Object.fromEntries(state.buffers.map((b) => [b.kind, b.count]));
  return {
    objects,
    stats: () => ({ total: state.total, kinds, budget }),
    update(dt) {
      stepParticles(state, dt);
      for (const entry of objects) {
        entry.geometry.attributes.position.needsUpdate = true;
        entry.geometry.attributes.color.needsUpdate = true;
      }
    },
    dispose() {
      for (const entry of objects) {
        scene?.remove(entry.points);
        entry.geometry.dispose();
        entry.material.dispose();
      }
      sprite.dispose();
      objects.length = 0;
    }
  };
}
