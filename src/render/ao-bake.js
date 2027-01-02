/**
 * IŞIN İZLEMELİ ORTAM ÖRTÜLMESİ (AO) — r19.
 *
 * Ne yapar: sahne açılışta bir kez kurulurken **her parçanın altı yüzü** için
 * yarıküre ışınları atar ve o yüzün ne kadar kapalı olduğunu ölçer. Sonuç, yüzey
 * alanıyla ağırlıklı tek bir çarpana indirilir ve instance rengine çarpılır:
 * masanın altı, duvar dipleri, dolap arkaları koyulaşır. Bu, three.js'in gölge
 * haritasının vermediği **temas karanlığıdır** (gölge haritası yalnız güneşten
 * gelen doğrudan ışığı keser, ortam ışığını kesmez).
 *
 * Örtücü geometri: parçaların kendisi (`world.parts` → kutu üçgenleri, ~37 bin
 * üçgen). Çarpışma kutuları **kullanılmaz**: mobilya çarpışma kutuları parçalarını
 * içine aldığı için her mobilya kendi kutusuyla örtülü görünüyordu (r19 ilk
 * denemesi). Parçanın kendi üçgenleri `skipOwner` ile atlanır.
 *
 * Ölçek: kapalı bir odada ışınların çoğu duvara çarpar, yani ham oran zaten
 * yüksektir. Bu yüzden sonuç sahne **medyanına göre** haritalanır (göreli AO);
 * mutlak eşleme tüm binayı eşit karartıyordu.
 *
 * Maliyet (docs/performance.md §1a3): BVH ≈ 37 bin üçgen + ~37 bin ışın →
 * açılışta ~0,2–0,5 s, kare başına **sıfır**. Düşük profilde örnek 0 → hiç
 * hesaplanmaz (r18 görünümü korunur).
 */

import { buildTriangleSoup, buildBvh, occluded, hemisphereDirection } from './raytracer.js';

/** Yüz başına ışın sayısı (profil → örnek). */
export const AO_SAMPLES = Object.freeze({ low: 0, medium: 1, high: 2 });

export const AO_DEFAULTS = Object.freeze({
  radius: 2.2, // m — AO etki yarıçapı (oda ölçeği)
  strength: 1.35, // medyandan sapmanın renge çevrilme şiddeti
  min: 0.5, // en karanlık çarpan
  max: 1.04, // en açık çarpan (1'i aşarsa hafif aydınlanma)
  offset: 0.03, // yüzden ışın başlangıç payı (m)
  probe: 0.06, // "gömülü yüz" testi mesafesi (m)
  pad: 0.01, // kutu şişirme: komşu kutuların dikişinden ışın kaçmasın
  minVolume: 1e-4 // m³ — bundan küçük parçalar örtücü listesine girmez (≈10 cm küp)
});

const FACE_AXES = [
  { axis: 0, sign: 1, normal: [1, 0, 0] },
  { axis: 0, sign: -1, normal: [-1, 0, 0] },
  { axis: 1, sign: 1, normal: [0, 1, 0] },
  { axis: 1, sign: -1, normal: [0, -1, 0] },
  { axis: 2, sign: 1, normal: [0, 0, 1] },
  { axis: 2, sign: -1, normal: [0, 0, -1] }
];

/**
 * Parçanın eksen hizalı sınır kutusu (yaw farkı AABB'ye yansıtılır, `rot` yok sayılır).
 * `kind:'cyl'` → ölçek (r, h, r).
 */
export function partBox(part, pad = AO_DEFAULTS.pad) {
  let sx;
  let sy;
  let sz;
  if (part.kind === 'cyl') {
    sx = 2 * part.r;
    sy = part.h;
    sz = 2 * part.r;
  } else {
    const raw = part.s || [0.1, 0.1, 0.1];
    const yaw = part.yaw || 0;
    const cos = Math.abs(Math.cos(yaw));
    const sin = Math.abs(Math.sin(yaw));
    sx = raw[0] * cos + raw[2] * sin;
    sy = raw[1];
    sz = raw[0] * sin + raw[2] * cos;
  }
  const hx = sx / 2 + pad;
  const hy = sy / 2 + pad;
  const hz = sz / 2 + pad;
  const [cx, cy, cz] = part.c;
  return { min: [cx - hx, cy - hy, cz - hz], max: [cx + hx, cy + hy, cz + hz] };
}

/**
 * Parçalardan örtücü üçgen havuzu (owner = parça indeksi).
 * `minVolume`'den küçük parçalar (cam çıtası, kol, vida) örtücü olmaz: AO'ya
 * katkıları görünmez, BVH'yi şişirirler (ölçüldü: ~%15 üçgen, aynı görüntü).
 */
export function buildPartSoup(parts, { minVolume = AO_DEFAULTS.minVolume } = {}) {
  const boxes = [];
  for (let index = 0; index < parts.length; index += 1) {
    const raw = partBox(parts[index], 0); // hacim dolgusuz ölçülür
    const volume = (raw.max[0] - raw.min[0]) * (raw.max[1] - raw.min[1]) * (raw.max[2] - raw.min[2]);
    if (volume >= minVolume) boxes.push({ ...partBox(parts[index]), owner: index });
  }
  return buildTriangleSoup(boxes, { owners: true });
}

/** Kutunun altı yüzü: merkez, dış normal ve alan ağırlığı. */
export function faceSamples(box) {
  const faces = [];
  for (const face of FACE_AXES) {
    const { axis, sign, normal } = face;
    const center = [
      axis === 0 ? box[sign > 0 ? 'max' : 'min'][0] : (box.min[0] + box.max[0]) / 2,
      axis === 1 ? box[sign > 0 ? 'max' : 'min'][1] : (box.min[1] + box.max[1]) / 2,
      axis === 2 ? box[sign > 0 ? 'max' : 'min'][2] : (box.min[2] + box.max[2]) / 2
    ];
    const size = [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]];
    const area = (size[(axis + 1) % 3] || 1e-6) * (size[(axis + 2) % 3] || 1e-6);
    faces.push({ center, normal, area, sign });
  }
  return faces;
}

/** Tek parça için area-ağırlıklı ham örtülme oranı (0 = tamamen açık). */
export function partOcclusion(bvh, part, index, options = {}) {
  const samples = options.samples ?? AO_SAMPLES.medium;
  const radius = options.radius ?? AO_DEFAULTS.radius;
  const offset = options.offset ?? AO_DEFAULTS.offset;
  const probe = options.probe ?? AO_DEFAULTS.probe;
  if (!bvh || !bvh.count || samples <= 0) return 0;
  const box = partBox(part);
  const faces = faceSamples(box);
  let weighted = 0;
  let weight = 0;
  for (const face of faces) {
    const origin = [
      face.center[0] + face.normal[0] * offset,
      face.center[1] + face.normal[1] * offset,
      face.center[2] + face.normal[2] * offset
    ];
    // Gömülü yüz (duvarın içine bakan yüz) ortalamaya katılmaz: görünmeyen yüzü
    // karartmak duvarın tamamını yanlışlıkla koyulaştırıyordu.
    if (occluded(bvh, origin, face.normal, probe + 0.02, index)) continue;
    let hits = 0;
    for (let i = 0; i < samples; i += 1) {
      const dir = samples === 1 ? face.normal : hemisphereDirection(i, samples, face.normal);
      if (occluded(bvh, origin, dir, radius, index)) hits += 1;
    }
    weighted += (hits / samples) * face.area;
    weight += face.area;
  }
  if (!weight) return 0.5; // her yüz gömülü → bilinmiyor, medyana yakın
  return weighted / weight;
}

function medianOf(values) {
  if (!values.length) return 0;
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.floor(sorted.length * 0.5)];
}

/**
 * Dünya parçaları ve kit yerleşimleri için AO çarpanı üretir (0,5–1,04).
 * @returns {{parts: Float32Array, kit: Float32Array, stats: object}}
 */
export function bakeAmbientOcclusion(world, options = {}) {
  const samples = options.samples ?? AO_SAMPLES.medium;
  const strength = options.strength ?? AO_DEFAULTS.strength;
  const min = options.min ?? AO_DEFAULTS.min;
  const max = options.max ?? AO_DEFAULTS.max;

  const parts = world.parts || [];
  const placements = world.kitPlacements || [];
  const partAo = new Float32Array(parts.length).fill(1);
  const kitAo = new Float32Array(placements.length).fill(1);
  const stats = {
    samples,
    parts: parts.length,
    kit: placements.length,
    triangles: 0,
    radius: options.radius ?? AO_DEFAULTS.radius,
    median: 1,
    ms: 0
  };
  if (samples <= 0 || !parts.length) return { parts: partAo, kit: kitAo, stats };

  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const soup = buildPartSoup(parts);
  const bvh = buildBvh(soup, { leafSize: 8 });
  stats.triangles = soup.count;
  if (!bvh.count) return { parts: partAo, kit: kitAo, stats };

  const ratios = new Float32Array(parts.length + placements.length);
  for (let i = 0; i < parts.length; i += 1) ratios[i] = partOcclusion(bvh, parts[i], i, { ...options, samples });
  for (let i = 0; i < placements.length; i += 1) {
    const p = placements[i];
    const box = {
      c: [p.x, p.elevation + (p.lift || 0) + (p.h || 1) / 2, p.z],
      s: [p.w || 0.4, p.h || 1, p.d || 0.4],
      yaw: p.rotY || 0
    };
    // Kit yerleşimleri dünya parçası değil → kendi üçgeni yok, skipOwner = -1.
    ratios[parts.length + i] = partOcclusion(bvh, box, -1, { ...options, samples });
  }

  const median = medianOf(ratios);
  stats.median = median;
  for (let i = 0; i < ratios.length; i += 1) {
    const value = Math.max(min, Math.min(max, 1 + (median - ratios[i]) * strength));
    if (i < parts.length) partAo[i] = value;
    else kitAo[i - parts.length] = value;
  }
  stats.ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started;
  return { parts: partAo, kit: kitAo, stats };
}
