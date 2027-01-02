/**
 * SİTE BAĞLAMI — gerçek konum, projeksiyon ve veri durumu (tek doğruluk kaynağı).
 *
 * KURAL: Buraya yalnızca **doğrulanmış** bilgi yazılır. Harita verisi
 * indirilemediğinde `dataStatus: 'missing'` kalır ve dış dünya üretilmez;
 * uydurma bina/yol/mahalle geometrisi üretmek yasak (kullanıcı talimatı §1, §19).
 */

export const SITE = Object.freeze({
  id: 'abdulhamidhan-fen-lisesi',
  name: 'Abdülhamid Han Fen Lisesi',
  settlement: 'Mehmet Akif Ersoy Mahallesi',
  address: '5329. Sokak No:16, Aksaray Merkez / Türkiye',
  // Kullanıcının verdiği başlangıç koordinatı (okul nesnesi).
  origin: Object.freeze({ lat: 38.35203, lon: 34.01513 }),
  projection: Object.freeze({
    epsg: 32636,
    zone: 36,
    hemisphere: 'N',
    centralMeridian: 33,
    // Oyun sözleşmesi: +X doğu, +Z güney, Y yukarı, 1 birim = 1 m.
    axes: Object.freeze({ x: 'east', z: 'south' })
  }),
  osm: Object.freeze({
    wayId: 454554767,
    url: 'https://www.openstreetmap.org/way/454554767',
    queryAreaMeters: 800 // ilk aşama yarıçapı (kullanıcı talimatı §2)
  }),
  /**
   * Veri durumu:
   *   'missing' → harita verisi yok; dış dünya ÜRETİLMEZ
   *   'partial' → bir kısmı var (hangi kısmı olduğu `dataNote`ta)
   *   'ready'   → bina + yol + alan verisi tam
   */
  dataStatus: 'partial',
  dataNote:
    'OSM/Overpass erişilemiyor (r31’de yeniden denendi: 000). Mahalle ayak izleri ve yol ' +
    'yüzeyleri kullanıcının verdiği uydu görüntüsünden ÖLÇÜLEREK türetildi ' +
    '(1.1428 m/px, ±30 m, provisional). Okul ve pansiyon parseli o kadrajın dışında ' +
    'kaldığı için kampüs geometrisi YOK ve uydurulmadı — bkz. src/data/campus.js.',
  attribution: Object.freeze({
    text: '© OpenStreetMap contributors',
    url: 'https://www.openstreetmap.org/copyright',
    license: 'ODbL 1.0'
  })
});

/**
 * Çalışma alanı: OSM verisi geldiğinde doldurulur (bbox metre cinsinden merkeze göre).
 * `null` = henüz bilinmiyor (mahalle sınırı da doğrulanmadı).
 */
export const EXTERIOR_BOUNDS = null;

/**
 * Bilinen ama henüz harita verisiyle doğrulanmamış kampüs bileşenleri.
 * `verified: false` olanlar oyuna **konmaz**; yalnızca eksik listesini tutar.
 */
export const CAMPUS_PROGRAM = Object.freeze([
  { id: 'dorm', name: 'Pansiyon binası', verified: true, note: 'Mevcut oyun dünyası (r27) — iç mekân korunuyor' },
  { id: 'school-main', name: 'Ana okul binası', verified: false, note: 'Ayak izi/kat sayısı OSM veya resmî fotoğraftan doğrulanacak' },
  { id: 'garden', name: 'Okul bahçesi', verified: false, note: 'Sınır geometrisi OSM’den' },
  { id: 'sports-hall', name: 'Spor salonu', verified: false, note: 'Konum doğrulanmadı' },
  { id: 'pitch-basketball', name: 'Basketbol sahası', verified: false, note: 'OSM leisure=pitch bekleniyor' },
  { id: 'pitch-football', name: 'Futbol sahası', verified: false, note: 'OSM leisure=pitch bekleniyor' },
  { id: 'gates', name: 'Kampüs girişleri', verified: false, note: 'OSM barrier=gate' },
  { id: 'neighborhood', name: 'Mehmet Akif Ersoy Mahallesi', verified: false, note: 'İdari sınır OSM’de aranacak; yoksa 800 m yarıçap' }
]);

export const ATTRIBUTION_TEXT = SITE.attribution.text;
