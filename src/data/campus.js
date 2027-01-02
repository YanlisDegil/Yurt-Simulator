/**
 * KAMPÜS VERİSİ — okul / pansiyon / bahçe (Aşama 1 çıktısı).
 *
 * KURAL (kullanıcı talimatı §1, §4, §5, §19):
 *   Doğrulanmamış bir yapının geometrisi **üretilmez**. Bu dosya "ne biliyoruz"
 *   sorusunun tek cevabıdır; `geometry: null` = "bilinmiyor", sıfır dikdörtgen
 *   değil. Dış dünya kurucusu bu boşlukları kapatmaz, **rapor eder**.
 *
 * Neden boş: bu ortamın dış ağı yalnızca npm/pypi/GitHub API'ye açık;
 * overpass-api.de, openstreetmap.org ve meb.k12.tr 000 döndürüyor (r30 ve r31'de
 * yeniden denendi). Uydu görüntüsünden türetilen ayak izleri mahalleyi kapsıyor,
 * ama **okul ve pansiyon parselini kapsamıyor** (okul kadrajın sol-alt köşesinde,
 * pansiyon kadrajda yok) — bu yüzden onlar için geometri yok.
 */

import { SITE, CAMPUS_PROGRAM } from './site-context.js';

/** Okulun kendisi: koordinat doğrulanmış tek kampüs nesnesi. */
export const SCHOOL_ANCHOR = Object.freeze({
  id: SITE.id,
  name: SITE.name,
  lat: SITE.origin.lat,
  lon: SITE.origin.lon,
  osm: Object.freeze({ type: 'way', id: SITE.osm.wayId, url: SITE.osm.url }),
  /** Koordinat kullanıcı tarafından verildi; çevrimdışı doğrulanamadı. */
  coordinateSource: 'user-provided OSM reference',
  coordinateVerified: false,
  coordinateNote: '38.35203 / 34.01513 kullanıcı beyanı; OSM API erişilemediği için çapraz kontrol edilemedi'
});

/**
 * Parsel parsel durum. `geometry: null` → ayak izi bilinmiyor, oyuna konmaz.
 * `positionRelation` → okula göre konum ilişkisi (biliniyorsa metre).
 */
export const CAMPUS_PARCELS = Object.freeze([
  Object.freeze({
    id: 'school-main',
    name: 'Ana okul binası',
    kind: 'school',
    geometry: null,
    levels: null,
    height: null,
    facadeColor: null,
    positionRelation: Object.freeze({ from: 'school-anchor', dxMeters: 0, dzMeters: 0 }),
    verified: false,
    reason: 'Ayak izi, kat sayısı ve cephe ölçüleri OSM/parsel verisi veya resmî fotoğraftan çıkarılamadı'
  }),
  Object.freeze({
    id: 'dorm',
    name: 'Pansiyon binası',
    kind: 'dorm',
    geometry: null,
    levels: null,
    height: null,
    facadeColor: null,
    positionRelation: null,
    verified: false,
    reason:
      'r27 iç mekânı mevcut (13.9 × 8.9 m ayak izi, 3 kat) ama binanın ARAZİDEKİ yeri ve yönü ' +
      'doğrulanmadı; okula göre konumu uydurulmayacak'
  }),
  Object.freeze({
    id: 'garden',
    name: 'Okul bahçesi',
    kind: 'garden',
    geometry: null,
    verified: false,
    reason: 'Bahçe sınırı, duvar/çit hattı ve kapı konumları için veri yok'
  }),
  Object.freeze({
    id: 'sports-hall',
    name: 'Spor salonu',
    kind: 'sports-hall',
    geometry: null,
    verified: false,
    reason: 'MEB sitesine erişilemedi; varlığı ve konumu doğrulanmadı'
  }),
  Object.freeze({
    id: 'pitch-basketball',
    name: 'Açık basketbol sahası',
    kind: 'pitch',
    geometry: null,
    verified: false,
    reason: 'OSM leisure=pitch aranamadı; konum yok'
  }),
  Object.freeze({
    id: 'pitch-football',
    name: 'Açık futbol sahası',
    kind: 'pitch',
    geometry: null,
    verified: false,
    reason: 'OSM leisure=pitch aranamadı; konum yok'
  }),
  Object.freeze({
    id: 'gates',
    name: 'Kampüs girişleri',
    kind: 'gate',
    geometry: null,
    verified: false,
    reason: 'OSM barrier=gate aranamadı'
  })
]);

/** Mahalle verisi: r30'da uydu görüntüsünden türetilen tek georeferanslı veri seti. */
export const NEIGHBORHOOD_DATA = Object.freeze({
  file: 'data/imagery/neighborhood.site.json',
  source: 'satellite-screenshot',
  derivedFromImagery: true,
  provisional: true,
  /** Görüntü doku olarak paketlenmez; yalnızca vektör türetildi (§15). */
  textureUse: 'none',
  counts: Object.freeze({ buildings: 389, roadSurfaces: 3221 }),
  georeference: Object.freeze({
    centerLat: 38.3549361,
    centerLon: 34.0245278,
    metersPerPixel: 1.1428,
    pixels: Object.freeze({ width: 1477, height: 705 }),
    accuracyMeters: 30,
    evidence: 'Ölçek çubuğu 175 px = 200 m; merkez↔okul haversine 881 m'
  }),
  /** Bu veri setinde HENÜZ OLMAYAN katmanlar (§1, §10, §11). */
  missingLayers: Object.freeze([
    'yaya yolları',
    'kaldırımlar',
    'bahçe duvarı / çit',
    'kapılar',
    'ağaçlar ve yeşil alanlar',
    'sportif alanlar',
    'POI (okul, cami, market, dükkân)',
    'yükseklik modeli (DEM)',
    'bina türü / kat sayısı / adı'
  ])
});

/** Kampüs geometrisi çizilebilir mi? (Bugün: hayır.) */
export function campusGeometryAvailable() {
  return CAMPUS_PARCELS.some((parcel) => parcel.geometry !== null);
}

/**
 * Oyuna konabilecek kampüs parçaları. Doğrulanmamış parçalar **dışarıda kalır**;
 * çağıran taraf bunları "eksi̇k" olarak raporlamak zorunda.
 */
export function resolvedCampusParcels() {
  return CAMPUS_PARCELS.filter((parcel) => parcel.verified && parcel.geometry);
}

export function unresolvedCampusParcels() {
  return CAMPUS_PARCELS.filter((parcel) => !parcel.geometry).map((parcel) => parcel.id);
}

/** Tek satırlık durum özeti (rapor ve log için). */
export function campusStatus() {
  const program = CAMPUS_PROGRAM.map((item) => ({ id: item.id, verified: item.verified }));
  return {
    anchor: { lat: SCHOOL_ANCHOR.lat, lon: SCHOOL_ANCHOR.lon, verified: SCHOOL_ANCHOR.coordinateVerified },
    parcels: CAMPUS_PARCELS.length,
    geometry: campusGeometryAvailable() ? 'partial' : 'none',
    resolved: resolvedCampusParcels().map((parcel) => parcel.id),
    unresolved: unresolvedCampusParcels(),
    program: program.length,
    neighborhood: {
      file: NEIGHBORHOOD_DATA.file,
      provisional: true,
      buildings: NEIGHBORHOOD_DATA.counts.buildings,
      missingLayers: NEIGHBORHOOD_DATA.missingLayers.length
    }
  };
}
