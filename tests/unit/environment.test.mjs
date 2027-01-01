/**
 * ORTAM HARİTASI (r17) — HDRI varlığı, yönü, PMREM sözleşmesi ve yedek yol.
 *
 * Neden bu testler: HDRI sessizce bozulabilecek üç yer taşıyor.
 *   1. **Dosya/başlık**: `.hdr` RGBE çözücüsü satır sırasını yanlış okursa
 *      gökyüzü baş aşağı gelir — gözle fark edilmesi zor, testte tek satır.
 *   2. **Yön**: `ENVIRONMENT.hdri.rotationDeg` gökyüzündeki güneşi sahne
 *      güneşine hizalar; kayarsa yansıma/gölge yönü tutarsız görünür.
 *   3. **Sızıntı**: PMREM hedefi ve doku dispose edilmezse profil değişiminde
 *      GPU belleği birikir (YS-05-05).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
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
const { HDRLoader } = await import('../../vendor/three/addons/loaders/HDRLoader.js');
const { createEnvSampler } = await import('../../tools/preview/env-map.mjs');
const { ENVIRONMENT } = await import('../../src/config.js');
const {
  buildEnvironment,
  disposeEnvironment,
  hdriRotationRadians,
  loadHdriTexture,
  pmremFromEquirect
} = await import('../../src/render/environment.js');
const { createEnvironment } = await import('../../src/render/createRenderer.js');

const HDRI_PATH = path.join(ROOT, 'public', 'models', 'hdri', 'sky.hdr');

let cachedTexture = null;
function loadHdri() {
  if (!cachedTexture) {
    const buffer = readFileSync(HDRI_PATH);
    cachedTexture = new HDRLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  }
  return cachedTexture;
}
function sampler() {
  const texture = loadHdri();
  return createEnvSampler({ ...texture, channels: 4 });
}

// --- sahte GL katmanı ---------------------------------------------------------

function fakeTexture(label = 'pmrem') {
  return { label, dispose() { this.disposed = true; }, clone() { return fakeTexture(label); } };
}

function fakeTarget() {
  const texture = fakeTexture();
  return { texture, dispose() { this.disposed = true; } };
}

function fakeRenderer() {
  return { id: 'fake-renderer' };
}

function fakePmremFactory({ target = fakeTarget(), fail = false } = {}) {
  const calls = [];
  const factory = (renderer) => {
    calls.push(renderer);
    return {
      fromEquirectangular(texture) {
        if (fail) throw new Error('PMREM patladı');
        calls.push({ equirect: texture });
        return target;
      },
      fromScene(scene, sigma) {
        if (fail) throw new Error('PMREM patladı (scene)');
        calls.push({ scene, sigma });
        return target;
      },
      dispose() { factory.disposed += 1; }
    };
  };
  factory.calls = calls;
  factory.disposed = 0;
  factory.target = target;
  return factory;
}

function fakeLoader({ fail = false } = {}) {
  return {
    loadAsync: async (url) => {
      if (fail) throw new Error(`404: ${url}`);
      return { isTexture: true, url, mapping: null, colorSpace: null, dispose() { this.disposed = true; } };
    }
  };
}

function makeScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9c7d4);
  scene.environmentIntensity = 1;
  return scene;
}

// --- 1. Varlık ----------------------------------------------------------------

test('HDRI varlığı: dosya var, makul boyutta ve 256×128 RGBE', () => {
  assert.ok(existsSync(HDRI_PATH), 'public/models/hdri/sky.hdr yok');
  const size = statSync(HDRI_PATH).size;
  // 512×128 yarım float EXR 260 KB'tı; RGBE 256×128 ≈ 97 KB. 200 KB üstü
  // mobil ilk yükleme bütçesini bozar.
  assert.ok(size > 20_000 && size < 200_000, `beklenmeyen boyut: ${size}`);

  const texture = loadHdri();
  assert.equal(texture.width, 256);
  assert.equal(texture.height, 128);
  assert.equal(texture.type, THREE.HalfFloatType, 'RGBE çözümü yarım float olmalı');
  // HDRLoader `flipY: true` ile gelir; .hdr satırları buna göre yazıldı.
  assert.equal(texture.flipY, true);
});

test('HDRI yönü: parlak güneş ufkun ÜSTÜNDE (doku baş aşağı değil)', () => {
  const env = sampler();
  // Satır sırası ters yazılsaydı güneş ufkun altına düşerdi (elevasyon -48°).
  let best = { l: -1, el: 0 };
  for (let az = -180; az < 180; az += 2) {
    for (let el = -89; el < 90; el += 2) {
      const a = (az * Math.PI) / 180;
      const e = (el * Math.PI) / 180;
      const l = env.luminance(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
      if (l > best.l) best = { l, el };
    }
  }
  assert.ok(best.el > 20, `en parlak nokta ${best.el}° yükseklikte — doku ters olabilir`);
  // Gökyüzü mavi ağırlıklı olmalı (zenit: mavi kanal kırmızıdan belirgin yüksek).
  const [r, , b] = env.sample(0, 1, 0);
  assert.ok(b > r * 1.5, 'zenit mavi ağırlıklı değil');
});

test('HDRI güneşi sahne güneşiyle hizalı (rotationDeg)', () => {
  const env = sampler();
  // Sahne güneşi: src/render/scene.js → DirectionalLight (17, 24, 12) → merkez.
  const sun = new THREE.Vector3(17, 24, 12).normalize();
  const rotated = sun.clone().applyEuler(new THREE.Euler(0, hdriRotationRadians(), 0));

  let brightest = { l: -1 };
  for (let az = -180; az < 180; az += 1) {
    for (let el = -89; el < 90; el += 1) {
      const a = (az * Math.PI) / 180;
      const e = (el * Math.PI) / 180;
      const l = env.luminance(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
      if (l > brightest.l) brightest = { l, az, el };
    }
  }
  assert.ok(brightest.l > 1000, 'HDRI içinde güneş diski bulunamadı');

  const probed = env.luminance(rotated.x, rotated.y, rotated.z);
  assert.ok(brightest.l > 0, 'tepe parlaklık ölçülemedi');
  const ratio = probed / brightest.l;
  // 1° ızgarada ölçüldüğü için tam eşleşme beklenmez; güneş diskinin içinde
  // kalmak yeterli (diskin açısal çapı ~2°, doku 256×128 ≈ 1.4°/teksel).
  assert.ok(ratio > 0.25, `hizalanan yön parlaklığı tepe değerin %${(ratio * 100).toFixed(0)}'ı`);
  assert.ok(Math.abs(brightest.az - 34.5) < 8, `güneş azimutu beklenen bölgede değil: ${brightest.az}`);
});

// --- 2. PMREM sözleşmesi ------------------------------------------------------

test('pmremFromEquirect: PMREM üreticisi her hâlükârda dispose edilir', () => {
  const factory = fakePmremFactory();
  const texture = { isTexture: true };
  const target = pmremFromEquirect(fakeRenderer(), texture, { createPmrem: factory });
  assert.equal(target, factory.target);
  assert.equal(factory.disposed, 1);
  assert.equal(factory.calls[1].equirect, texture, 'eşlenik küre doku PMREM’e verilmeli');
});

test('pmremFromEquirect: hata olsa bile üretici kapatılır', () => {
  const factory = fakePmremFactory({ fail: true });
  assert.throws(() => pmremFromEquirect(fakeRenderer(), { isTexture: true }, { createPmrem: factory }));
  assert.equal(factory.disposed, 1);
});

test('loadHdriTexture: eşlenik küre eşlemesi ve doğrusal renk uzayı atanır', async () => {
  const texture = await loadHdriTexture({ createLoader: async () => fakeLoader() });
  assert.equal(texture.mapping, THREE.EquirectangularReflectionMapping);
  assert.equal(texture.colorSpace, THREE.LinearSRGBColorSpace);
});

test('createEnvironment(disabled): sahneye dokunmaz, null döner', async () => {
  const scene = makeScene();
  const result = await createEnvironment(fakeRenderer(), scene, false);
  assert.equal(result, null);
  assert.equal(scene.environment, null);
});

// --- 3. HDRI yolu -------------------------------------------------------------

test('HDRI yolu: ortam + arka plan + güneş hizası sahneye bağlanır', async () => {
  const scene = makeScene();
  const factory = fakePmremFactory();
  const environment = await buildEnvironment(fakeRenderer(), scene, {
    createPmrem: factory,
    loadTexture: loadHdriTexture.bind(null, { createLoader: async () => fakeLoader() })
  });

  assert.equal(environment.source, 'hdri');
  assert.equal(environment.url, ENVIRONMENT.hdri.url);
  assert.equal(scene.environment, environment.texture);
  assert.equal(scene.background, environment.texture, 'gökyüzü pencerelerden görünmeli');
  assert.equal(scene.environmentIntensity, ENVIRONMENT.hdri.intensity);
  assert.equal(scene.backgroundIntensity, ENVIRONMENT.hdri.backgroundIntensity);
  assert.equal(scene.backgroundBlurriness, ENVIRONMENT.hdri.backgroundBlurriness);
  assert.ok(Math.abs(scene.environmentRotation.y - hdriRotationRadians()) < 1e-9);
  assert.ok(Math.abs(scene.backgroundRotation.y - hdriRotationRadians()) < 1e-9);
});

test('HDRI yolu: kaynak eşlenik küre doku PMREM’e kopyalandıktan sonra bırakılır', async () => {
  const scene = makeScene();
  let source = null;
  const environment = await buildEnvironment(fakeRenderer(), scene, {
    createPmrem: fakePmremFactory(),
    loadTexture: async ({ url }) => {
      source = { isTexture: true, url, dispose() { this.disposed = true; } };
      return source;
    }
  });
  assert.equal(environment.source, 'hdri');
  assert.equal(source.disposed, true);
});

test('HDRI yolu: düşük profilde (environment=false) hiç yüklenmez', async () => {
  const scene = makeScene();
  let loaded = false;
  const result = await createEnvironment(fakeRenderer(), scene, false, {
    loadTexture: async () => { loaded = true; return { isTexture: true }; }
  });
  assert.equal(result, null);
  assert.equal(loaded, false);
});

// --- 4. Yedek yol -------------------------------------------------------------

test('yedek: HDRI yüklenemezse prosedürel oda ortamı kurulur', async () => {
  const scene = makeScene();
  const factory = fakePmremFactory();
  const room = { disposed: false, dispose() { this.disposed = true; } };
  const env = await buildEnvironment(fakeRenderer(), scene, {
    createPmrem: factory,
    createRoom: async () => room,
    loadTexture: async () => { throw new Error('404 sky.hdr'); }
  });

  assert.equal(env.source, 'procedural');
  assert.equal(scene.environment, env.texture);
  assert.equal(scene.environmentIntensity, ENVIRONMENT.proceduralIntensity);
  assert.equal(scene.background instanceof THREE.Color, true, 'arka plan rengi korunmalı');
  assert.equal(room.disposed, true);
  // Prosedürel yol `fromScene(room, sigma)` kullanır.
  const call = factory.calls.find((entry) => entry.scene === room);
  assert.ok(call, 'fromScene çağrılmadı');
  assert.equal(call.sigma, ENVIRONMENT.proceduralSigma);
});

test('yedek: PMREM patlarsa da prosedürele düşülür (çift hata sahneyi boş bırakmaz)', async () => {
  const scene = makeScene();
  let attempt = 0;
  const environment = await buildEnvironment(fakeRenderer(), scene, {
    createPmrem: () => {
      attempt += 1;
      const broken = attempt === 1;
      return {
        fromEquirectangular() { if (broken) throw new Error('PMREM patladı'); return fakeTarget(); },
        fromScene() { return fakeTarget(); },
        dispose() {}
      };
    },
    createRoom: async () => ({ dispose() {} }),
    loadTexture: async () => ({ isTexture: true, dispose() {} })
  });
  assert.equal(environment.source, 'procedural');
  assert.ok(scene.environment);
});

test('yedek: her iki yol da çökerse sahne yansımasız açılır (hata fırlatılmaz)', async () => {
  const scene = makeScene();
  const environment = await buildEnvironment(fakeRenderer(), scene, {
    createPmrem: fakePmremFactory({ fail: true }),
    createRoom: async () => ({ dispose() {} }),
    loadTexture: async () => ({ isTexture: true, dispose() {} })
  });
  assert.equal(environment, null);
  assert.equal(scene.environment, null);
});

// --- 5. Teardown --------------------------------------------------------------

test('disposeEnvironment: sahne durumu geri yüklenir, doku+hedef bırakılır', async () => {
  const scene = makeScene();
  const factory = fakePmremFactory();
  const environment = await buildEnvironment(fakeRenderer(), scene, {
    createPmrem: factory,
    loadTexture: async () => ({ isTexture: true, mapping: null, colorSpace: null, dispose() { this.disposed = true; } })
  });
  const { texture, target } = environment;

  disposeEnvironment(environment, scene);

  assert.equal(texture.disposed, true, 'PMREM dokusu dispose edilmeli');
  assert.equal(target.disposed, true, 'render target dispose edilmeli');
  assert.equal(scene.environment, null);
  assert.equal(scene.background instanceof THREE.Color, true, 'arka plan rengi geri gelmeli');
  assert.equal(scene.background.getHex(), 0xb9c7d4);
  assert.equal(scene.backgroundIntensity, 1, 'üç varsayılanına dönmeli');
  assert.equal(scene.backgroundBlurriness, 0);
  assert.equal(scene.environmentIntensity, 1);
});

test('profil değişimi: kur → bırak → yeniden kur döngüsü sızdırmaz', async () => {
  const scene = makeScene();
  const factory = fakePmremFactory();
  const deps = {
    createPmrem: factory,
    loadTexture: async () => ({ isTexture: true, mapping: null, colorSpace: null, dispose() { this.disposed = true; } })
  };
  for (let i = 0; i < 3; i += 1) {
    const environment = await buildEnvironment(fakeRenderer(), scene, deps);
    assert.equal(scene.environment, environment.texture);
    disposeEnvironment(environment, scene);
    assert.equal(scene.environment, null);
  }
  assert.equal(scene.background.getHex(), 0xb9c7d4);
});
