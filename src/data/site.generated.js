/**
 * OTOMATİK ÜRETİLİR — `tools/map/ingest-osm.mjs`
 *
 * ŞU AN BOŞ: OSM verisi indirilemedi (bu sandbox yalnızca npm/pypi/GitHub API'ye
 * çıkabiliyor; overpass-api.de / openstreetmap.org erişilemiyor).
 * Bu yüzden dış dünya GEOMETRİSİ ÜRETİLMEZ — uydurma bina/yol yok.
 *
 * Veri geldiğinde:
 *   node tools/map/fetch-overpass.mjs 800
 *   node tools/map/ingest-osm.mjs data/osm/abdulhamidhan-fen-lisesi-r800.json
 * ve bu dosya gerçek OSM öğeleriyle yeniden yazılır.
 *
 * © OpenStreetMap contributors — ODbL 1.0 — https://www.openstreetmap.org/copyright
 */

export const SITE_DATA = {
  meta: {
    site: 'abdulhamidhan-fen-lisesi',
    source: null,
    generatedAt: null,
    counts: { buildings: 0, roads: 0, paths: 0, areas: 0, barriers: 0, gates: 0, trees: 0, pois: 0 }
  },
  buildings: [],
  roads: [],
  paths: [],
  areas: [],
  barriers: [],
  gates: [],
  trees: [],
  pois: []
};

export default SITE_DATA;
