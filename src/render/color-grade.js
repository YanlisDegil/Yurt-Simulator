/**
 * RENK DERECELENDİRME (COLOR GRADING) — r24
 *
 * Neden ayrı modül: renk derecelendirmesi **veri**dir (preset parametreleri),
 * **saf matematik**tir (JS, test edilebilir) ve **GPU karşılığı**dır (GLSL).
 * Üçü tek kaynaktan üretilmezse ekrandaki görüntü ile belgelenen değerler
 * ayrışır. Burada:
 *
 *   • `GRADE_PRESETS`  — adlandırılmış presetler (sabah / gündüz / ikindi /
 *                        akşam / gece / nötr), tümü **ekran (sRGB) uzayında**
 *   • `gradeAt(dk)`    — saate göre **yumuşak geçişli** parametre çözümü
 *   • `gradeRgb`       — saf fonksiyon: bir pikseli derecelendirir
 *   • `applyGradeRgba` — yazılımsal önizleme için tampon uygulaması
 *   • `GRADE_FRAGMENT` — aynı boru hattının GLSL karşılığı (tek geçişli
 *                        tam ekran quad; `createColorGradePass`)
 *
 * Neden ekran uzayı: LUT tabanlı derecelendirme (film endüstrisinde yaygın)
 * tone-mapping SONRASI 8 bit görüntüye uygulanır. Böylece ACES çıktısı ile
 * derecelendirme çakışmaz ve JS önizlemesi GPU çıktısıyla birebir aynı
 * matematiği kullanır (aynı adımlar, aynı katsayılar, aynı sıra).
 *
 * TONE-MAPPING NOTU: three r188, tone-mapping'i **yalnız tuvale** çizerken
 * uygular (`currentRenderTarget === null`). Sahne bir render target'a
 * çizildiğinde HDR değerler doğrusal kalır. Bu yüzden derecelendirme geçişi
 * ACES filmic eğrisini ve sRGB kodlamayı **kendisi** uygular; renderer'ın
 * `toneMappingExposure` değeri `uToneExposure` uniform'u ile geçirilir.
 * Böylece derecelendirme kapalıyken (doğrudan tuval) ve açıkken (geçiş)
 * görüntü aynı pozlamada kalır.
 *
 * Boru hattı sırası (JS ve GLSL'de AYNI):
 *   1. pozlama            c *= exposure
 *   2. beyaz dengesi      sıcaklık (turuncu↔mavi) + tint (yeşil↔magenta)
 *   3. lift/gamma/gain    kanal başına (ASC CDL'in sadeleştirilmiş hâli)
 *   4. kontrast           0.5 pivotu çevresinde
 *   5. doygunluk          Rec.709 luma çevresinde
 *   6. vinyet             kenarlarda yumuşak karartma
 *   7. grain              deterministik, düşük genlikli film taneciği
 *
 * Sınır (dürüst): bu modül HDR/LUT dosyası kullanmaz; parametreler sayısal
 * olarak tanımlıdır ve 3B LUT üretimi kapsam dışıdır. Gölge/bölge bazlı
 * (power window) derecelendirme yoktur.
 */

/** Derecelendirme parametrelerinin kanonik sırası (uniform ve test sözleşmesi). */
export const GRADE_KEYS = Object.freeze([
  'exposure',
  'temperature',
  'tint',
  'contrast',
  'saturation',
  'pivot',
  'lift',
  'gamma',
  'gain',
  'vignette',
  'grain'
]);

/**
 * Presetler. Değer aralıkları bilinçli olarak dar tutuldu: iç mekân sahnesinde
 * aşırı doygunluk/filtre görünümü istenmiyor, "aynı yurdun farklı saatleri"
 * hissi hedefleniyor.
 */
export const GRADE_PRESETS = Object.freeze({
  /** Referans: hiçbir şey yapmayan derecelendirme (test ve "kapat" için). */
  notr: Object.freeze({
    label: 'Nötr',
    exposure: 1,
    temperature: 0,
    tint: 0,
    contrast: 1,
    saturation: 1,
    pivot: 0.5,
    lift: [0, 0, 0],
    gamma: [1, 1, 1],
    gain: [1, 1, 1],
    vignette: 0,
    grain: 0
  }),
  /** 06:30–08:30 — soğuk sabah ışığı, hafif yüksek pozlama, temiz gölgeler. */
  sabah: Object.freeze({
    label: 'Sabah',
    exposure: 1.05,
    temperature: -0.18,
    tint: 0.02,
    contrast: 1.02,
    saturation: 0.98,
    pivot: 0.48,
    lift: [0.012, 0.018, 0.026],
    gamma: [1.02, 1, 0.98],
    gain: [0.98, 1, 1.03],
    vignette: 0.12,
    grain: 0.006
  }),
  /** 08:30–16:30 — gün ışığı: nötre en yakın, hafif sıcak beyazlar. */
  gunduz: Object.freeze({
    label: 'Gündüz',
    exposure: 1.04,
    temperature: 0.04,
    tint: 0,
    contrast: 1.06,
    saturation: 1.04,
    pivot: 0.5,
    lift: [0.004, 0.004, 0.006],
    gamma: [1, 1, 1],
    gain: [1.02, 1.01, 0.99],
    vignette: 0.1,
    grain: 0.004
  }),
  /** 16:30–19:30 — altın saat: sıcak, yüksek kontrast, hafif turuncu gölge. */
  ikindi: Object.freeze({
    label: 'İkindi',
    exposure: 1.06,
    temperature: 0.22,
    tint: 0.02,
    contrast: 1.1,
    saturation: 1.08,
    pivot: 0.46,
    lift: [0.02, 0.008, 0.0],
    gamma: [0.98, 1, 1.02],
    gain: [1.06, 1.01, 0.94],
    vignette: 0.2,
    grain: 0.008
  }),
  /** 19:30–22:30 — tungsten aydınlatma: sıcak, gölgeler hafif mavi. */
  aksam: Object.freeze({
    label: 'Akşam',
    exposure: 0.98,
    temperature: 0.16,
    tint: -0.02,
    contrast: 1.12,
    saturation: 1.02,
    pivot: 0.44,
    lift: [-0.004, 0.0, 0.018],
    gamma: [1.02, 1, 0.96],
    gain: [1.04, 0.99, 0.92],
    vignette: 0.28,
    grain: 0.01
  }),
  /** 22:30–06:00 — gece: soğuk, düşük doygunluk, güçlü vinyet. */
  gece: Object.freeze({
    label: 'Gece',
    exposure: 0.86,
    temperature: -0.3,
    tint: -0.03,
    contrast: 1.16,
    saturation: 0.82,
    pivot: 0.4,
    lift: [0.0, 0.006, 0.03],
    gamma: [1.06, 1.02, 0.94],
    gain: [0.92, 0.97, 1.04],
    vignette: 0.42,
    grain: 0.014
  })
});

/**
 * Saat anahtarları: [dakika, preset]. Aradaki her dakika iki komşu preset
 * arasında **doğrusal** karıştırılır (ani sıçrama yok — gün doğumu/batımı
 * geçişi 90 dakika sürer).
 */
export const GRADE_KEYFRAMES = Object.freeze([
  [0, 'gece'],
  [5 * 60 + 30, 'gece'],
  [7 * 60, 'sabah'],
  [9 * 60, 'gunduz'],
  [16 * 60 + 30, 'gunduz'],
  [18 * 60, 'ikindi'],
  [19 * 60 + 30, 'aksam'],
  [22 * 60 + 30, 'gece'],
  [24 * 60, 'gece']
]);

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
const lerp = (a, b, t) => a + (b - a) * t;

function cloneParams(preset) {
  return {
    exposure: preset.exposure,
    temperature: preset.temperature,
    tint: preset.tint,
    contrast: preset.contrast,
    saturation: preset.saturation,
    pivot: preset.pivot,
    lift: [...preset.lift],
    gamma: [...preset.gamma],
    gain: [...preset.gain],
    vignette: preset.vignette,
    grain: preset.grain
  };
}

/** Adlandırılmış presetin kopyası (dışarıdan değiştirilemez). */
export function presetParams(name = 'gunduz') {
  const preset = GRADE_PRESETS[name];
  if (!preset) throw new Error(`bilinmeyen derecelendirme preseti: ${name}`);
  return cloneParams(preset);
}

/** İki parametre kümesini `t` (0..1) oranında karıştırır. */
export function blendParams(a, b, t) {
  const k = clamp01(t);
  return {
    exposure: lerp(a.exposure, b.exposure, k),
    temperature: lerp(a.temperature, b.temperature, k),
    tint: lerp(a.tint, b.tint, k),
    contrast: lerp(a.contrast, b.contrast, k),
    saturation: lerp(a.saturation, b.saturation, k),
    pivot: lerp(a.pivot, b.pivot, k),
    lift: [0, 1, 2].map((i) => lerp(a.lift[i], b.lift[i], k)),
    gamma: [0, 1, 2].map((i) => lerp(a.gamma[i], b.gamma[i], k)),
    gain: [0, 1, 2].map((i) => lerp(a.gain[i], b.gain[i], k)),
    vignette: lerp(a.vignette, b.vignette, k),
    grain: lerp(a.grain, b.grain, k)
  };
}

/**
 * Saate göre derecelendirme. Dönüş: `{ preset, from, to, t, params }`
 *   • `preset` — baskın preset adı (belge/HUD için),
 *   • `from`/`to`/`t` — aktif geçiş (t=0 → from, t=1 → to),
 *   • `params` — doğrudan uniform'lara yazılabilir sayısal küme.
 */
export function gradeAt(totalMinutes) {
  const minutes = ((Number(totalMinutes) || 0) % 1440 + 1440) % 1440;
  for (let i = 0; i < GRADE_KEYFRAMES.length - 1; i += 1) {
    const [startMinute, startName] = GRADE_KEYFRAMES[i];
    const [endMinute, endName] = GRADE_KEYFRAMES[i + 1];
    if (minutes < startMinute || minutes > endMinute) continue;
    const span = Math.max(1e-6, endMinute - startMinute);
    const t = (minutes - startMinute) / span;
    if (startName === endName) {
      return {
        preset: startName,
        from: startName,
        to: endName,
        t: 0,
        params: presetParams(startName)
      };
    }
    const params =
      t <= 0
        ? presetParams(startName)
        : t >= 1
          ? presetParams(endName)
          : blendParams(presetParams(startName), presetParams(endName), t);
    return {
      preset: t < 0.5 ? startName : endName,
      from: startName,
      to: endName,
      t,
      params
    };
  }
  // Anahtar aralığı dışı (normalde olmaz): geceye düş.
  return { preset: 'gece', from: 'gece', to: 'gece', t: 0, params: presetParams('gece') };
}

/** sRGB kodlama (0..1 doğrusal → 0..1 ekran). */
export function encodeSrgb(value) {
  const c = value <= 0 ? 0 : value;
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** sRGB çözme (ekran → doğrusal). */
export function decodeSrgb(value) {
  const c = clamp01(value);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Rec.709 luma (ekran uzayında). */
export function luma709(rgb) {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

/**
 * Deterministik grain: aynı (x, y, seed) her zaman aynı değeri verir.
 * Sinüs tabanlı hash — GPU tarafındaki `fract(sin(...))` ile aynı ailedendir
 * (birebir aynı bit deseni iddia edilmez, aynı istatistik iddia edilir).
 */
export function grainAt(x, y, seed) {
  const value = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * Vinyet çarpanı: merkezde 1, `radius = 1` (köşe) yönünde `1 - vignette`.
 * Yarıçap, en-boy oranından bağımsız olsun diye kare UV'de hesaplanır.
 */
export function vignetteAt(u, v, strength) {
  if (!strength) return 1;
  const dx = (u - 0.5) * 2;
  const dy = (v - 0.5) * 2;
  const radius = Math.min(1, Math.hypot(dx, dy) / Math.SQRT2);
  const edge = radius <= 0.35 ? 0 : (radius - 0.35) / 0.65;
  const falloff = edge * edge * (3 - 2 * edge); // smoothstep
  return 1 - strength * falloff;
}

/**
 * ACES filmic tone-mapping — three.js `ACESFilmicToneMapping` ile **aynı**
 * katsayılar (vendor/three/three.module.js, `ACESFilmicToneMapping`).
 * Girdi doğrusal HDR, çıktı 0..1 doğrusal.
 *
 * Matrisler GLSL'de sütun-önce yazıldığı için burada satır toplamı olarak
 * açıldı; katsayılar değiştirilirse iki taraf birlikte güncellenmelidir
 * (`tests/unit/color-grade.test.mjs` bunu denetler).
 */
export function toneMapAces(rgb, exposure = 1.06) {
  const scale = exposure / 0.6;
  const r = rgb[0] * scale;
  const g = rgb[1] * scale;
  const b = rgb[2] * scale;
  // ACESInputMat (GLSL sütunları satır olarak açıldı)
  const ir = 0.59719 * r + 0.35458 * g + 0.04823 * b;
  const ig = 0.076 * r + 0.90834 * g + 0.01566 * b;
  const ib = 0.0284 * r + 0.13383 * g + 0.83777 * b;
  // RRTAndODTFit
  const fit = (v) => {
    const a = v * (v + 0.0245786) - 0.000090537;
    const den = v * (0.983729 * v + 0.432951) + 0.238081;
    return den === 0 ? 0 : a / den;
  };
  const fr = fit(ir);
  const fg = fit(ig);
  const fb = fit(ib);
  // ACESOutputMat (GLSL sütunları satır olarak açıldı)
  return [
    clamp01(1.60475 * fr - 0.53108 * fg - 0.07367 * fb),
    clamp01(-0.10208 * fr + 1.10813 * fg - 0.00605 * fb),
    clamp01(-0.00327 * fr - 0.07276 * fg + 1.07602 * fb)
  ];
}

/**
 * Tam boru hattı: doğrusal HDR → ACES → sRGB kodlama → derecelendirme.
 * GPU'daki tek geçişin JS karşılığıdır; yazılımsal önizleme ve testler bunu
 * kullanır. Girdi `rgb` doğrusal (0..∞), çıktı ekran uzayı 0..1.
 */
export function gradeLinearRgb(rgb, params, { exposure = 1.06, uv = null } = {}) {
  const mapped = toneMapAces(rgb, exposure);
  return gradeRgb([encodeSrgb(mapped[0]), encodeSrgb(mapped[1]), encodeSrgb(mapped[2])], params, uv);
}

/**
 * Tek pikseli derecelendirir. Girdi/çıktı **ekran (sRGB) uzayında** 0..1.
 * `u`, `v` — kare içindeki normalize konum (vinyet için); verilmezse merkez.
 */
export function gradeRgb(rgb, params, uv) {
  const p = params || presetParams('gunduz');
  let [r, g, b] = rgb;

  // 1) pozlama
  r *= p.exposure;
  g *= p.exposure;
  b *= p.exposure;

  // 2) beyaz dengesi: sıcaklık kırmızı↔mavi, tint yeşil↔magenta
  const tempR = 1 + 0.14 * p.temperature;
  const tempB = 1 - 0.14 * p.temperature;
  const tintG = 1 - 0.07 * p.tint;
  const tintRB = 1 + 0.05 * p.tint;
  r *= tempR * tintRB;
  g *= tintG;
  b *= tempB * tintRB;

  // 3) lift / gamma / gain (kanal başına)
  const channels = [r, g, b];
  for (let i = 0; i < 3; i += 1) {
    const lift = p.lift[i];
    const gain = p.gain[i];
    const gamma = Math.max(0.2, p.gamma[i]);
    const scaled = channels[i] * (gain - lift) + lift;
    channels[i] = Math.pow(Math.max(0, scaled), 1 / gamma);
  }
  [r, g, b] = channels;

  // 4) kontrast (pivot çevresinde)
  r = (r - p.pivot) * p.contrast + p.pivot;
  g = (g - p.pivot) * p.contrast + p.pivot;
  b = (b - p.pivot) * p.contrast + p.pivot;

  // 5) doygunluk (Rec.709 luma çevresinde)
  const l = luma709([r, g, b]);
  r = l + (r - l) * p.saturation;
  g = l + (g - l) * p.saturation;
  b = l + (b - l) * p.saturation;

  // 6) vinyet
  const uvPoint = uv || { u: 0.5, v: 0.5 };
  const vig = vignetteAt(uvPoint.u, uvPoint.v, p.vignette);
  r *= vig;
  g *= vig;
  b *= vig;

  // 7) grain
  if (p.grain > 0) {
    const noise = grainAt(uvPoint.u * 1920, uvPoint.v * 1080, 1) - 0.5;
    r += noise * p.grain;
    g += noise * p.grain;
    b += noise * p.grain;
  }

  return [clamp01(r), clamp01(g), clamp01(b)];
}

/**
 * Yazılımsal önizleme: RGBA tamponunu (sRGB 8-bit) yerinde derecelendirir.
 * `alpha` korunur. GPU yolu yokken kanıt üretmenin tek dürüst aracıdır.
 */
export function applyGradeRgba(rgba, width, height, params) {
  const out = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const uv = { u: (x + 0.5) / width, v: (y + 0.5) / height };
      const graded = gradeRgb(
        [rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255],
        params,
        uv
      );
      out[i] = Math.round(graded[0] * 255);
      out[i + 1] = Math.round(graded[1] * 255);
      out[i + 2] = Math.round(graded[2] * 255);
      out[i + 3] = rgba[i + 3];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ GPU yolu */

/**
 * Tam ekran derecelendirme shader'ı. `gradeRgb` ile **aynı adımlar, aynı sıra**.
 * Doku sRGB kodlu olduğu için sampler çözümü yapılmaz; iş ekran uzayında yapılır
 * ve doğrudan tuval'e yazılır.
 */
export const GRADE_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uToneExposure;
uniform float uExposure;
uniform float uTemperature;
uniform float uTint;
uniform float uContrast;
uniform float uSaturation;
uniform float uPivot;
uniform vec3 uLift;
uniform vec3 uGamma;
uniform vec3 uGain;
uniform float uVignette;
uniform float uGrain;
uniform float uSeed;

varying vec2 vUv;

float luma709(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// three.js ACESFilmicToneMapping ile aynı katsayılar (r188).
vec3 rrtAndOdtFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 toneMapAces(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3( 1.60475, -0.10208, -0.00327),
    vec3(-0.53108,  1.10813, -0.07276),
    vec3(-0.07367, -0.00605,  1.07602)
  );
  color *= uToneExposure / 0.6;
  color = ACESInputMat * color;
  color = rrtAndOdtFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}

// sRGB kodlama (doğrusal 0..1 → ekran 0..1), JS encodeSrgb ile aynı.
vec3 encodeSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float grainNoise(vec2 p, float seed) {
  float value = sin(p.x * 12.9898 + p.y * 78.233 + seed * 37.719) * 43758.5453;
  return fract(value);
}

void main() {
  // 0) doğrusal HDR → ACES → sRGB (render target tone-mapping uygulamaz)
  vec3 c = encodeSrgb(toneMapAces(texture2D(tDiffuse, vUv).rgb));

  // 1) pozlama
  c *= uExposure;

  // 2) beyaz dengesi
  float tempR = 1.0 + 0.14 * uTemperature;
  float tempB = 1.0 - 0.14 * uTemperature;
  float tintG = 1.0 - 0.07 * uTint;
  float tintRB = 1.0 + 0.05 * uTint;
  c *= vec3(tempR * tintRB, tintG, tempB * tintRB);

  // 3) lift / gamma / gain
  c = pow(max(vec3(0.0), c * (uGain - uLift) + uLift), 1.0 / max(vec3(0.2), uGamma));

  // 4) kontrast
  c = (c - uPivot) * uContrast + uPivot;

  // 5) doygunluk
  float l = luma709(c);
  c = vec3(l) + (c - vec3(l)) * uSaturation;

  // 6) vinyet
  vec2 d = (vUv - 0.5) * 2.0;
  float radius = min(1.0, length(d) / 1.41421356);
  float edge = smoothstep(0.35, 1.0, radius);
  c *= 1.0 - uVignette * edge;

  // 7) grain
  if (uGrain > 0.0) {
    float noise = grainNoise(vUv * uResolution, uSeed) - 0.5;
    c += noise * uGrain;
  }

  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

export const GRADE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Sahneyi bir render target'a çizip üstüne derecelendirme quad'ı bindirir.
 * `THREE` dışarıdan verilir: Node testlerinde sahte (stub) three ile boru hattı
 * sözleşmesi (hedef boyutu, uniform yazımı, dispose) doğrulanabilir.
 */
export function createColorGradePass({ THREE, renderer, params = null, samples = 0 }) {
  if (!THREE || !renderer) throw new Error('createColorGradePass: THREE ve renderer gerekli');

  const uniforms = {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uToneExposure: { value: 1.06 },
    uExposure: { value: 1 },
    uTemperature: { value: 0 },
    uTint: { value: 0 },
    uContrast: { value: 1 },
    uSaturation: { value: 1 },
    uPivot: { value: 0.5 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uSeed: { value: 0 }
  };

  const target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    // HDR: sahne doğrusal çizilir, tone-mapping geçişte yapılır.
    type: THREE.HalfFloatType,
    depthBuffer: true,
    stencilBuffer: false,
    samples
  });
  if (target.texture) {
    target.texture.colorSpace = THREE.LinearSRGBColorSpace;
    target.texture.generateMipmaps = false;
  }
  uniforms.tDiffuse.value = target.texture;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: GRADE_VERTEX,
    fragmentShader: GRADE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(mesh);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let seed = 0;
  let enabled = true;
  let currentParams = params ? { ...params } : presetParams('gunduz');

  function setToneExposure(value) {
    if (Number.isFinite(value) && value > 0) uniforms.uToneExposure.value = value;
  }

  function setParams(next) {
    if (!next) return;
    currentParams = { ...currentParams, ...next };
    uniforms.uExposure.value = currentParams.exposure;
    uniforms.uTemperature.value = currentParams.temperature;
    uniforms.uTint.value = currentParams.tint;
    uniforms.uContrast.value = currentParams.contrast;
    uniforms.uSaturation.value = currentParams.saturation;
    uniforms.uPivot.value = currentParams.pivot;
    uniforms.uLift.value.set(currentParams.lift[0], currentParams.lift[1], currentParams.lift[2]);
    uniforms.uGamma.value.set(currentParams.gamma[0], currentParams.gamma[1], currentParams.gamma[2]);
    uniforms.uGain.value.set(currentParams.gain[0], currentParams.gain[1], currentParams.gain[2]);
    uniforms.uVignette.value = currentParams.vignette;
    uniforms.uGrain.value = currentParams.grain;
  }

  function setSize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    target.setSize(w, h);
    uniforms.uResolution.value.set(w, h);
  }

  function render(scene, camera) {
    if (!enabled) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    // Grain'i her karede kaydır: film taneciği donmuş görünmesin.
    seed = (seed + 1) % 997;
    uniforms.uSeed.value = seed;
    renderer.render(quadScene, quadCamera);
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    target.dispose();
  }

  setParams(currentParams);

  return {
    render,
    setParams,
    setToneExposure,
    setSize,
    dispose,
    uniforms,
    material,
    target,
    quadScene,
    get params() {
      return { ...currentParams };
    },
    get enabled() {
      return enabled;
    },
    set enabled(value) {
      enabled = Boolean(value);
    }
  };
}
