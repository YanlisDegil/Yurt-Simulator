/**
 * r24 — RENK DERECELENDİRME testleri.
 *
 * İki katman doğrulanır:
 *   1. **Saf matematik** (JS): presetler, saat çözümü, ACES, boru hattı adımları,
 *      vinyet/grain determinizmi. GPU olmadan tam olarak test edilebilir.
 *   2. **Geçiş sözleşmesi**: `createColorGradePass` sahte (stub) three ile
 *      kurulur; hedef boyutu, uniform yazımı, dispose ve "kapalıyken doğrudan
 *      tuval" davranışı denetlenir. Gerçek GPU çıktısı bu ortamda doğrulanamaz
 *      (bkz. docs/r24-renk-derecelendirme.md §sınırlar).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GRADE_KEYS,
  GRADE_PRESETS,
  GRADE_KEYFRAMES,
  GRADE_FRAGMENT,
  GRADE_VERTEX,
  applyGradeRgba,
  blendParams,
  createColorGradePass,
  decodeSrgb,
  encodeSrgb,
  gradeAt,
  gradeLinearRgb,
  gradeRgb,
  grainAt,
  luma709,
  presetParams,
  toneMapAces,
  vignetteAt
} from '../../src/render/color-grade.js';

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('r24 — presetler eksiksiz, aralıklar güvenli ve donmuş', () => {
  const names = Object.keys(GRADE_PRESETS);
  for (const expected of ['notr', 'sabah', 'gunduz', 'ikindi', 'aksam', 'gece']) {
    assert.ok(names.includes(expected), `${expected} preseti yok`);
  }
  for (const [name, preset] of Object.entries(GRADE_PRESETS)) {
    for (const key of GRADE_KEYS) {
      if (['lift', 'gamma', 'gain'].includes(key)) {
        assert.equal(preset[key].length, 3, `${name}.${key} üç kanal olmalı`);
        for (const value of preset[key]) assert.ok(Number.isFinite(value), `${name}.${key} NaN`);
      } else {
        assert.ok(Number.isFinite(preset[key]), `${name}.${key} sayı olmalı`);
      }
    }
    assert.ok(preset.exposure > 0.5 && preset.exposure < 1.6, `${name}: pozlama aralığı`);
    assert.ok(preset.contrast >= 0.9 && preset.contrast <= 1.3, `${name}: kontrast aralığı`);
    assert.ok(preset.saturation >= 0.6 && preset.saturation <= 1.3, `${name}: doygunluk aralığı`);
    assert.ok(Math.abs(preset.temperature) <= 0.5, `${name}: sıcaklık aralığı`);
    assert.ok(preset.vignette >= 0 && preset.vignette <= 0.5, `${name}: vinyet aralığı`);
    assert.ok(preset.grain >= 0 && preset.grain <= 0.05, `${name}: grain aralığı`);
    assert.ok(Object.isFrozen(preset), `${name}: preset donmuş olmalı`);
  }
  // `notr` gerçekten kimlik olmalı: hiçbir kanalı kaydırmaz.
  const identity = gradeRgb([0.31, 0.62, 0.87], presetParams('notr'), { u: 0.5, v: 0.5 });
  assert.ok(close(identity[0], 0.31, 1e-9));
  assert.ok(close(identity[1], 0.62, 1e-9));
  assert.ok(close(identity[2], 0.87, 1e-9));
});

test('r24 — bilinmeyen preset çökmez, açık hata verir', () => {
  assert.throws(() => presetParams('yok-boyle-bir-sey'), /bilinmeyen derecelendirme preseti/);
  const copy = presetParams('gece');
  copy.exposure = 99;
  assert.notEqual(presetParams('gece').exposure, 99, 'dönen kopya bağımsız olmalı');
});

test('r24 — saat → preset: yumuşak geçiş, ani sıçrama yok', () => {
  assert.equal(gradeAt(3 * 60).preset, 'gece');
  assert.equal(gradeAt(9 * 60 + 30).preset, 'gunduz');
  assert.equal(gradeAt(20 * 60).preset, 'aksam');

  // Gün boyunca dakika dakika gez: komşu dakikalar arasında büyük sıçrama olmamalı.
  let previous = gradeAt(0).params;
  let worst = 0;
  for (let minute = 1; minute <= 24 * 60; minute += 1) {
    const current = gradeAt(minute % 1440).params;
    worst = Math.max(
      worst,
      Math.abs(current.exposure - previous.exposure),
      Math.abs(current.contrast - previous.contrast),
      Math.abs(current.temperature - previous.temperature),
      Math.abs(current.vignette - previous.vignette)
    );
    previous = current;
  }
  assert.ok(worst < 0.01, `geçiş sıçraması çok büyük: ${worst.toFixed(4)}`);

  // Anahtar kareler gece yarısını aşarken de tanımlı.
  assert.equal(gradeAt(0).from, 'gece');
  assert.equal(gradeAt(24 * 60).preset, 'gece');
  assert.equal(gradeAt(-30).preset, gradeAt(1410).preset, 'negatif dakika sarmalı');
});

test('r24 — anahtar kareler sıralı ve presetleri kapsıyor', () => {
  let last = -1;
  for (const [minute, name] of GRADE_KEYFRAMES) {
    assert.ok(minute > last, `anahtar kareler sıralı değil: ${minute}`);
    last = minute;
    assert.ok(GRADE_PRESETS[name], `bilinmeyen preset: ${name}`);
  }
  assert.equal(GRADE_KEYFRAMES[0][0], 0);
  assert.equal(GRADE_KEYFRAMES[GRADE_KEYFRAMES.length - 1][0], 1440);
});

test('r24 — ACES filmic: nötr griden nötr çıkar, tepe 1.0 ile sınırlı', () => {
  for (const level of [0.05, 0.18, 0.5, 1, 3, 10, 100]) {
    const [r, g, b] = toneMapAces([level, level, level], 1.06);
    assert.ok(close(r, g, 1e-5) && close(g, b, 1e-5), `gri nötr değil: ${level}`);
    assert.ok(r >= 0 && r <= 1, `aralık dışı: ${level} → ${r}`);
  }
  // Monoton: daha fazla ışık daha parlak sonuç.
  let previous = -1;
  for (const level of [0.01, 0.05, 0.2, 0.5, 1, 2, 4, 8]) {
    const value = toneMapAces([level, level, level], 1.06)[0];
    assert.ok(value > previous, `ACES monoton değil: ${level}`);
    previous = value;
  }
  // Pozlama artışı çıktıyı artırır.
  assert.ok(
    toneMapAces([0.4, 0.4, 0.4], 1.5)[0] > toneMapAces([0.4, 0.4, 0.4], 0.8)[0],
    'pozlama etkisiz'
  );
});

test('r24 — sRGB kodlama/çözme tersinir ve referans noktaları doğru', () => {
  for (const value of [0, 0.002, 0.02, 0.18, 0.5, 0.75, 1]) {
    assert.ok(close(decodeSrgb(encodeSrgb(value)), value, 1e-6), `sRGB turu: ${value}`);
  }
  assert.ok(close(encodeSrgb(0), 0, 1e-12));
  assert.ok(close(encodeSrgb(1), 1, 1e-6));
  assert.ok(close(luma709([1, 1, 1]), 1, 1e-9));
  // Rec.709 ağırlıkları toplamı 1 olmalı (beyaz → luma 1).
  assert.ok(close(0.2126 + 0.7152 + 0.0722, 1, 1e-4));
});

test('r24 — boru hattı adımları: pozlama, kontrast, doygunluk, sıcaklık', () => {
  const base = presetParams('notr');
  const pixel = [0.4, 0.5, 0.6];

  // Pozlama çarpar.
  const brighter = gradeRgb(pixel, { ...base, exposure: 1.2 });
  assert.ok(close(brighter[0], 0.48, 1e-9), 'pozlama uygulanmadı');

  // Kontrast pivot çevresinde açar: pivotun altı koyulaşır, üstü aydınlanır.
  const pivot = 0.5;
  const contrast = gradeRgb(pixel, { ...base, contrast: 1.3 });
  assert.ok(contrast[0] < pixel[0], 'kontrast koyu tarafı koyulaştırmadı');
  assert.ok(close(gradeRgb([pivot, pivot, pivot], { ...base, contrast: 1.9 })[0], pivot, 1e-9));

  // Doygunluk 0 → tam gri (kanallar eşit).
  const gray = gradeRgb([0.9, 0.2, 0.4], { ...base, saturation: 0 });
  assert.ok(close(gray[0], gray[1], 1e-9) && close(gray[1], gray[2], 1e-9), 'doygunluk 0 gri değil');

  // Sıcaklık: + kırmızıyı artırır, maviyi azaltır.
  const warm = gradeRgb([0.5, 0.5, 0.5], { ...base, temperature: 0.3 });
  assert.ok(warm[0] > 0.5 && warm[2] < 0.5, 'sıcaklık beyaz dengesi çalışmıyor');
  const cool = gradeRgb([0.5, 0.5, 0.5], { ...base, temperature: -0.3 });
  assert.ok(cool[0] < 0.5 && cool[2] > 0.5, 'soğuk beyaz dengesi çalışmıyor');

  // Gama kanal başına: 1'den büyük gama gölgeleri kaldırır.
  const lifted = gradeRgb([0.2, 0.2, 0.2], { ...base, gamma: [1.4, 1.4, 1.4] });
  assert.ok(lifted[0] > 0.2, 'gama gölgeyi kaldırmadı');

  // Çıktı her zaman 0..1.
  for (const preset of Object.values(GRADE_PRESETS)) {
    for (const value of [[0, 0, 0], [1, 1, 1], [3, -1, 0.5]]) {
      for (const channel of gradeRgb(value, preset, { u: 0, v: 1 })) {
        assert.ok(channel >= 0 && channel <= 1, 'kanal aralık dışı');
      }
    }
  }
});

test('r24 — vinyet: merkez korunur, köşe kararır, güçle artar', () => {
  assert.equal(vignetteAt(0.5, 0.5, 0.4), 1);
  const ui = { u: 0, v: 0 };
  assert.ok(vignetteAt(ui.u, ui.v, 0.4) < 0.7, 'köşe yeterince karamıyor');
  assert.ok(vignetteAt(ui.u, ui.v, 0.2) > vignetteAt(ui.u, ui.v, 0.4), 'güç etkisiz');
  assert.equal(vignetteAt(0, 0, 0), 1);

  const params = { ...presetParams('notr'), vignette: 0.5 };
  const center = gradeRgb([0.5, 0.5, 0.5], params, { u: 0.5, v: 0.5 })[0];
  const corner = gradeRgb([0.5, 0.5, 0.5], params, { u: 0.02, v: 0.02 })[0];
  assert.ok(close(center, 0.5, 1e-9) && corner < center, 'vinyet boru hattında çalışmıyor');
});

test('r24 — grain deterministik ve genliği sınırlı', () => {
  const a = grainAt(120.5, 64.25, 7);
  const b = grainAt(120.5, 64.25, 7);
  const c = grainAt(120.5, 64.25, 8);
  assert.equal(a, b, 'grain deterministik değil');
  assert.notEqual(a, c, 'tohum etkisiz');
  for (let i = 0; i < 200; i += 1) {
    const value = grainAt(i * 3.7, i * 1.3, i % 97);
    assert.ok(value >= 0 && value < 1, 'grain 0..1 dışında');
  }
  // Grain genliği görüntüyü 2 * grain'den fazla oynatamaz.
  const noisy = { ...presetParams('notr'), grain: 0.05 };
  const plain = gradeRgb([0.5, 0.5, 0.5], presetParams('notr'), { u: 0.3, v: 0.7 });
  const shaken = gradeRgb([0.5, 0.5, 0.5], noisy, { u: 0.3, v: 0.7 });
  assert.ok(Math.abs(shaken[0] - plain[0]) <= 0.0501, 'grain genliği aşıldı');
});

test('r24 — tampon uygulaması: boyut korunur, alfa korunur, kimlik bozmaz', () => {
  const width = 4;
  const height = 3;
  const source = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    source[i * 4] = 40 + i;
    source[i * 4 + 1] = 80 + i;
    source[i * 4 + 2] = 120 + i;
    source[i * 4 + 3] = 200;
  }
  const identity = applyGradeRgba(source, width, height, presetParams('notr'));
  assert.equal(identity.length, source.length);
  for (let i = 0; i < source.length; i += 4) {
    assert.equal(identity[i + 3], source[i + 3], 'alfa değişti');
    for (let c = 0; c < 3; c += 1) {
      assert.ok(Math.abs(identity[i + c] - source[i + c]) <= 1, 'kimlik preseti rengi bozdu');
    }
  }
  const night = applyGradeRgba(source, width, height, presetParams('gece'));
  assert.notDeepEqual([...night], [...identity], 'gece preseti hiçbir şey değiştirmedi');
});

test('r24 — doğrusal boru hattı: ACES + sRGB + derecelendirme birlikte', () => {
  const params = presetParams('gunduz');
  const mapped = gradeLinearRgb([0.5, 0.5, 0.5], params, { exposure: 1.06, uv: { u: 0.5, v: 0.5 } });
  const expected = gradeRgb(
    [encodeSrgb(toneMapAces([0.5, 0.5, 0.5], 1.06)[0]), encodeSrgb(toneMapAces([0.5, 0.5, 0.5], 1.06)[1]), encodeSrgb(toneMapAces([0.5, 0.5, 0.5], 1.06)[2])],
    params,
    { u: 0.5, v: 0.5 }
  );
  for (let c = 0; c < 3; c += 1) assert.ok(close(mapped[c], expected[c], 1e-9));
  // Vinyet köşede koyulaştırır.
  const corner = gradeLinearRgb([0.5, 0.5, 0.5], presetParams('gece'), { uv: { u: 0.01, v: 0.01 } });
  const center = gradeLinearRgb([0.5, 0.5, 0.5], presetParams('gece'), { uv: { u: 0.5, v: 0.5 } });
  assert.ok(corner[1] < center[1], 'doğrusal boru hattında vinyet yok');
});

test('r24 — shader: tüm parametreler uniform, pipeline sırası belgelenmiş', () => {
  for (const uniform of [
    'tDiffuse',
    'uResolution',
    'uToneExposure',
    'uExposure',
    'uTemperature',
    'uTint',
    'uContrast',
    'uSaturation',
    'uPivot',
    'uLift',
    'uGamma',
    'uGain',
    'uVignette',
    'uGrain',
    'uSeed'
  ]) {
    assert.ok(GRADE_FRAGMENT.includes(`uniform`), 'uniform bloğu yok');
    assert.ok(
      new RegExp(`uniform\\s+\\w+\\s+${uniform}\\s*;`).test(GRADE_FRAGMENT),
      `${uniform} uniform'u shader'da yok`
    );
  }
  // ACES ve sRGB aşamaları geçişte bulunmalı (tone-mapping render target'ta yapılmaz).
  assert.ok(/vec3\s+toneMapAces\(/.test(GRADE_FRAGMENT), 'ACES fonksiyonu yok');
  assert.ok(GRADE_FRAGMENT.includes('encodeSrgb'), 'sRGB kodlama yok');
  assert.ok(GRADE_FRAGMENT.includes('ACESInputMat'), 'ACES giriş matrisi yok');
  // Adım sırası bozulmamalı: ACES → pozlama → lift/gamma/gain → kontrast → doygunluk → vinyet → grain.
  const order = [
    'toneMapAces(',
    'uExposure',
    'uLift',
    'uContrast',
    'uSaturation',
    'uVignette',
    'uGrain'
  ].map((token) => GRADE_FRAGMENT.lastIndexOf(token));
  for (let i = 1; i < order.length; i += 1) {
    assert.ok(order[i] > order[i - 1], 'shader boru hattı sırası bozuk');
  }
  // Vertex shader tam ekran quad: pozisyon doğrudan kırpma uzayında.
  assert.ok(GRADE_VERTEX.includes('gl_Position = vec4(position.xy'), 'vertex shader quad değil');
});

/* ------------------------------------------------------- geçiş sözleşmesi */

function stubThree() {
  const calls = { targets: [], disposals: [] };
  class Vector2 {
    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }
    set(x, y) {
      this.x = x;
      this.y = y;
      return this;
    }
  }
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    set(x, y, z) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
  }
  class Texture {
    constructor() {
      this.colorSpace = null;
      this.generateMipmaps = true;
    }
  }
  class WebGLRenderTarget {
    constructor(width, height, options = {}) {
      this.width = width;
      this.height = height;
      this.options = options;
      this.texture = new Texture();
      this.sizes = [];
    }
    setSize(width, height) {
      this.width = width;
      this.height = height;
      this.sizes.push([width, height]);
    }
    dispose() {
      calls.disposals.push('target');
    }
  }
  class ShaderMaterial {
    constructor(options) {
      Object.assign(this, options);
    }
    dispose() {
      calls.disposals.push('material');
    }
  }
  class PlaneGeometry {
    constructor(w, h) {
      this.w = w;
      this.h = h;
    }
    dispose() {
      calls.disposals.push('geometry');
    }
  }
  class Mesh {
    constructor(geometry, material) {
      this.geometry = geometry;
      this.material = material;
      this.frustumCulled = true;
    }
  }
  class Scene {
    constructor() {
      this.children = [];
    }
    add(child) {
      this.children.push(child);
    }
  }
  class OrthographicCamera {
    constructor(...args) {
      this.args = args;
    }
  }
  return {
    calls,
    Vector2,
    Vector3,
    WebGLRenderTarget,
    ShaderMaterial,
    PlaneGeometry,
    Mesh,
    Scene,
    OrthographicCamera,
    LinearFilter: 1006,
    HalfFloatType: 1016,
    LinearSRGBColorSpace: 'srgb-linear'
  };
}

function stubRenderer() {
  const renders = [];
  let current = '__none__';
  return {
    renders,
    setRenderTarget(target) {
      current = target;
      renders.push({ call: 'setRenderTarget', target });
    },
    clear() {
      renders.push({ call: 'clear', target: current });
    },
    render(scene) {
      renders.push({ call: 'render', scene, target: current });
    }
  };
}

test('r24 — geçiş: HDR hedef, uniform yazımı, boyut ve dispose', () => {
  const THREE = stubThree();
  const renderer = stubRenderer();
  const pass = createColorGradePass({ THREE, renderer, params: presetParams('aksam') });

  // HDR hedef: tone-mapping geçişte yapılacağı için HalfFloat ve doğrusal uzay.
  assert.equal(pass.target.options.type, THREE.HalfFloatType, 'HDR hedef değil');
  assert.equal(pass.target.texture.colorSpace, THREE.LinearSRGBColorSpace, 'hedef doğrusal değil');
  assert.equal(pass.target.texture.generateMipmaps, false, 'mipmap gereksiz');

  // Uniform'lar presete göre yazılır.
  assert.ok(close(pass.uniforms.uExposure.value, GRADE_PRESETS.aksam.exposure));
  assert.ok(close(pass.uniforms.uVignette.value, GRADE_PRESETS.aksam.vignette));
  assert.deepEqual(
    [pass.uniforms.uGain.value.x, pass.uniforms.uGain.value.y, pass.uniforms.uGain.value.z],
    GRADE_PRESETS.aksam.gain
  );

  // setParams yalnız verilen alanları günceller.
  pass.setParams({ contrast: 1.5 });
  assert.equal(pass.uniforms.uContrast.value, 1.5);
  assert.ok(close(pass.uniforms.uExposure.value, GRADE_PRESETS.aksam.exposure), 'kısmi güncelleme diğer alanı bozdu');

  // Boyut: iki kez setSize → hedef boyutu ve çözünürlük uniform'u güncel.
  pass.setSize(0, -4);
  assert.equal(pass.target.width, 1, 'boyut en az 1 olmalı');
  pass.setSize(1280, 720);
  assert.equal(pass.target.width, 1280);
  assert.equal(pass.uniforms.uResolution.value.x, 1280);

  // Çizim: sahne hedefe, sonra quad ekrana (ara temizleme dâhil).
  const scene = { isScene: true };
  const camera = { isCamera: true };
  pass.render(scene, camera);
  const stages = renderer.renders.filter((entry) => entry.call === 'render');
  assert.equal(stages[0].target, pass.target, 'sahne hedefe çizilmedi');
  assert.equal(stages[stages.length - 1].target, null, 'quad tuvale çizilmedi');
  assert.ok(
    renderer.renders.some((entry) => entry.call === 'clear' && entry.target === pass.target),
    'hedef temizlenmedi'
  );
  assert.ok(pass.uniforms.uSeed.value >= 1, 'grain tohumu ilerlemedi');

  // Kapalıyken doğrudan tuval.
  pass.render(scene, camera);
  const before = renderer.renders.length;
  pass.enabled = false;
  pass.render(scene, camera);
  const tail = renderer.renders.slice(before);
  assert.equal(tail[0].target, null, 'kapalıyken hedefe çizildi');
  assert.equal(tail.filter((entry) => entry.call === 'render').length, 1, 'kapalıyken tek çizim olmalı');
  assert.equal(tail.filter((entry) => entry.call === 'setRenderTarget').length, 1, 'kapalıyken hedef değişmemeli');

  // Dispose üç kaynağı da bırakır.
  pass.dispose();
  assert.deepEqual(THREE.calls.disposals.sort(), ['geometry', 'material', 'target']);
});

test('r24 — geçiş: pozlama uniform olarak geçirilir, geçersiz değer yok sayılır', () => {
  const THREE = stubThree();
  const pass = createColorGradePass({ THREE, renderer: stubRenderer() });
  assert.equal(pass.uniforms.uToneExposure.value, 1.06, 'varsayılan pozlama three ile aynı olmalı');
  pass.setToneExposure(1.4);
  assert.equal(pass.uniforms.uToneExposure.value, 1.4);
  pass.setToneExposure(0);
  pass.setToneExposure(NaN);
  assert.equal(pass.uniforms.uToneExposure.value, 1.4, 'geçersiz pozlama kabul edildi');
});

test('r24 — geçiş: THREE/renderer eksikse açık hata', () => {
  assert.throws(() => createColorGradePass({}), /THREE ve renderer gerekli/);
  const THREE = stubThree();
  assert.throws(() => createColorGradePass({ THREE }), /THREE ve renderer gerekli/);
});
