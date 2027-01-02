/**
 * COĞRAFİ KOORDİNAT SİSTEMİ — WGS84 → UTM 36N (EPSG:32636) → OYUN DÜNYASI
 *
 * Tek ve test edilebilir dönüşüm. Bütün dış dünya (kampüs, bahçe, mahalle,
 * yollar, binalar) bu fonksiyonlarla yerleştirilir; hiçbir modül kendi başına
 * enlem/boylamı X/Z'ye çevirmez.
 *
 * SÖZLEŞME (mevcut oyun sözleşmesiyle aynı):
 *   1 birim = 1 metre, Y yukarı, +X doğu, +Z GÜNEY, -Z kuzey.
 *
 * Neden UTM?
 *   Enlem/boylamı doğrudan X/Z yapmak metre cinsinden bozulma üretir
 *   (1° boylam Aksaray'da ≈ 87 km, 1° enlem ≈ 111 km). UTM 36N, Aksaray için
 *   doğru dilimdir (30°–36°D) ve ölçek hatası dilim ortasında %0.04'ten azdır.
 *
 * Yöntem: Snyder, "Map Projections — A Working Manual" (USGS PP 1395),
 * §8-9/8-10 (Transverse Mercator). Dilim içinde milimetre mertebesinde doğru.
 */

export const WGS84 = Object.freeze({
  a: 6378137.0,
  f: 1 / 298.257223563,
  get e2() {
    return 2 * this.f - this.f * this.f;
  }
});

export const UTM_ZONE = Object.freeze({
  zone: 36,
  hemisphere: 'N',
  epsg: 32636,
  centralMeridian: 33, // derece — 36. dilim: 30°D…36°D, merkez 33°D
  k0: 0.9996,
  falseEasting: 500000,
  falseNorthing: 0
});

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

const A = WGS84.a;
const F = WGS84.f;
const E2 = 2 * F - F * F;
const EP2 = E2 / (1 - E2);
const K0 = UTM_ZONE.k0;
const LON0 = UTM_ZONE.centralMeridian * D2R;

// Meridyen yayı (Snyder 3-21 / 8-8) katsayıları.
const M_COEF = {
  a0: 1 - E2 / 4 - (3 * E2 * E2) / 64 - (5 * E2 ** 3) / 256,
  a2: (3 * E2) / 8 + (3 * E2 * E2) / 32 + (45 * E2 ** 3) / 1024,
  a4: (15 * E2 * E2) / 256 + (45 * E2 ** 3) / 1024,
  a6: (35 * E2 ** 3) / 3072
};

function meridionalArc(phi) {
  return (
    A *
    (M_COEF.a0 * phi -
      M_COEF.a2 * Math.sin(2 * phi) +
      M_COEF.a4 * Math.sin(4 * phi) -
      M_COEF.a6 * Math.sin(6 * phi))
  );
}

/** Enlem/boylam (derece) → UTM 36N doğu/kuzey (metre). */
export function toUtm(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('toUtm: geçersiz koordinat');
  if (lat < -80 || lat > 84) throw new Error('toUtm: enlem UTM aralığı dışında');
  const phi = lat * D2R;
  const lam = lon * D2R;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);

  const N = A / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  const T = tanPhi * tanPhi;
  const C = EP2 * cosPhi * cosPhi;
  const Aa = cosPhi * (lam - LON0);
  const M = meridionalArc(phi);

  const east =
    UTM_ZONE.falseEasting +
    K0 *
      N *
      (Aa +
        ((1 - T + C) * Aa ** 3) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * Aa ** 5) / 120);

  const north =
    UTM_ZONE.falseNorthing +
    K0 *
      (M +
        N *
          tanPhi *
          (Aa ** 2 / 2 +
            ((5 - T + 9 * C + 4 * C * C) * Aa ** 4) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * Aa ** 6) / 720));

  return { east, north, zone: UTM_ZONE.zone, hemisphere: UTM_ZONE.hemisphere };
}

/** UTM 36N doğu/kuzey (metre) → enlem/boylam (derece). */
export function fromUtm(east, north) {
  if (!Number.isFinite(east) || !Number.isFinite(north)) throw new Error('fromUtm: geçersiz koordinat');
  const x = east - UTM_ZONE.falseEasting;
  const y = north - UTM_ZONE.falseNorthing;
  const M = y / K0;
  const mu = M / (A * M_COEF.a0);

  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const tanPhi1 = Math.tan(phi1);

  const C1 = EP2 * cosPhi1 * cosPhi1;
  const T1 = tanPhi1 * tanPhi1;
  const N1 = A / Math.sqrt(1 - E2 * sinPhi1 * sinPhi1);
  const R1 = (A * (1 - E2)) / (1 - E2 * sinPhi1 * sinPhi1) ** 1.5;
  const D = x / (N1 * K0);

  const lat =
    phi1 -
    ((N1 * tanPhi1) / R1) *
      (D ** 2 / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6) / 720);

  const lon =
    LON0 +
    (D -
      ((1 + 2 * T1 + C1) * D ** 3) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5) / 120) /
      cosPhi1;

  return { lat: lat * R2D, lon: lon * R2D };
}

/**
 * Yerel dünya projeksiyonu — sitenin gerçek koordinatını (0,0) yapar.
 *
 * @param {{lat:number, lon:number}} origin  dünya başlangıç noktası (okul köşesi)
 */
export function createLocalFrame(origin) {
  if (!origin || !Number.isFinite(origin.lat) || !Number.isFinite(origin.lon)) {
    throw new Error('createLocalFrame: origin {lat, lon} gerekli');
  }
  const base = toUtm(origin.lat, origin.lon);

  // +X doğu (doğu artar), +Z güney (kuzey azalır → z negatif).
  const toWorld = (lat, lon) => {
    const u = toUtm(lat, lon);
    return { x: u.east - base.east, z: -(u.north - base.north) };
  };
  const toGeo = (x, z) => fromUtm(base.east + x, base.north - z);

  return { origin: { ...origin }, base, toWorld, toGeo };
}

/** İki coğrafi nokta arası mesafe (m) — kontrol/test için. */
export function haversineMeters(a, b) {
  const R = 6371008.8;
  const dLat = (b.lat - a.lat) * D2R;
  const dLon = (b.lon - a.lon) * D2R;
  const la1 = a.lat * D2R;
  const la2 = b.lat * D2R;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Dünya koordinatında iki nokta arası mesafe (m) — düzlemsel. */
export function worldDistance(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/**
 * Bir dünya noktasının hangi UTM diliminde olduğunu doğrular.
 * Dilim dışına çıkan veri sessizce yanlış yere düşmesin diye testlerde kullanılır.
 */
export function zoneOf(lon) {
  return Math.floor((lon + 180) / 6) + 1;
}
