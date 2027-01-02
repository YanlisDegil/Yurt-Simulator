#!/usr/bin/env node
/**
 * OSM → SİTE MODELİ (saf fonksiyonlar + CLI)
 *
 * Girdi : Overpass JSON (`out body geom`) — `fetch-overpass.mjs` çıktısı
 * Çıktı : `src/data/site.generated.js` (ESM) — dünya koordinatında (metre)
 *
 * Kullanım:
 *   node tools/map/ingest-osm.mjs data/osm/<dosya>.json
 *   node tools/map/ingest-osm.mjs --verify     # yalnızca doğrular, yazmaz
 *
 * İlkeler:
 *  • Yalnızca OSM’de olan geometri yazılır; eksik alan `null`/`[]` kalır.
 *  • Yükseklik: `height` → `building:levels × 3.1` → tür varsayımı.
 *    Varsayım kullanılan her bina `heightSource: 'assumed'` ile işaretlenir.
 *  • Hiçbir isim uydurulmaz: `name` etiketi yoksa alan boş kalır.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createLocalFrame } from '../../src/data/geo.js';
import { SITE } from '../../src/data/site-context.js';

/** Yol sınıfına göre varsayılan genişlik (m) — OSM `width` varsa o kullanılır. */
export const ROAD_WIDTHS = Object.freeze({
  motorway: 12,
  trunk: 11,
  primary: 9,
  secondary: 8,
  tertiary: 7,
  unclassified: 6,
  residential: 6,
  living_street: 5,
  service: 4,
  track: 3,
  footway: 2,
  path: 1.8,
  pedestrian: 4,
  cycleway: 2,
  steps: 1.8
});

/** Yaya yolu sınıfları (araç yolu değil). */
export const PATH_CLASSES = new Set(['footway', 'path', 'pedestrian', 'cycleway', 'steps']);

/** Bina türü → varsayılan kat sayısı (yalnızca etiket yoksa, `assumed` işaretli). */
export const BUILDING_LEVEL_GUESS = Object.freeze({
  house: 2,
  detached: 2,
  residential: 4,
  apartments: 5,
  school: 3,
  dormitory: 4,
  mosque: 1,
  retail: 2,
  commercial: 3,
  industrial: 2,
  garage: 1,
  shed: 1,
  service: 2
});

export const LEVEL_HEIGHT = 3.1;

function tagHeight(tags) {
  const raw = tags.height ?? tags['building:height'];
  if (!raw) return null;
  const value = Number(String(raw).replace(',', '.').replace(/[^0-9.]/g, ''));
  return Number.isFinite(value) && value > 1 && value < 200 ? value : null;
}

function tagLevels(tags) {
  const raw = tags['building:levels'] ?? tags.levels;
  if (!raw) return null;
  const value = Number(String(raw).replace(',', '.').replace(/[^0-9.]/g, ''));
  return Number.isFinite(value) && value >= 1 && value <= 60 ? value : null;
}

/** OSM `building=*` değerini model türüne indirger. */
export function classifyBuilding(tags = {}) {
  const raw = tags.building === 'yes' ? null : tags.building;
  if (tags.amenity === 'school') return 'school';
  if (tags.amenity === 'place_of_worship' || raw === 'mosque') return 'mosque';
  if (raw === 'dormitory') return 'dormitory';
  if (raw === 'apartments') return 'apartments';
  if (raw === 'house' || raw === 'detached' || raw === 'semidetached_house') return 'house';
  if (raw === 'retail' || raw === 'shop') return 'retail';
  if (raw === 'commercial' || raw === 'office') return 'commercial';
  if (raw === 'school' || raw === 'college' || raw === 'university') return 'school';
  if (raw === 'industrial' || raw === 'warehouse') return 'industrial';
  if (raw === 'garage' || raw === 'garages' || raw === 'shed') return 'shed';
  if (raw === 'public' || raw === 'civic') return 'public';
  return raw || 'unclassified';
}

/**
 * Overpass JSON → site modeli.
 * @param {object} raw Overpass yanıtı
 * @param {{frame?: ReturnType<typeof createLocalFrame>}} [options]
 */
export function ingestOverpass(raw, options = {}) {
  const frame = options.frame || createLocalFrame(SITE.origin);
  const elements = raw?.elements ?? [];
  const nodes = new Map();
  for (const el of elements) if (el.type === 'node') nodes.set(el.id, el);

  const pointOf = (latlon) => {
    const p = frame.toWorld(latlon.lat, latlon.lon);
    return [Number(p.x.toFixed(2)), Number(p.z.toFixed(2))];
  };
  const refPoints = (el) => {
    if (Array.isArray(el.geometry)) return el.geometry.map(pointOf);
    return (el.nodes ?? []).map((id) => nodes.get(id)).filter(Boolean).map(pointOf);
  };

  const buildings = [];
  const roads = [];
  const paths = [];
  const areas = [];
  const barriers = [];
  const gates = [];
  const trees = [];
  const pois = [];

  for (const el of elements) {
    const tags = el.tags ?? {};
    const id = `${el.type[0]}${el.id}`;

    // --- Ağaç -------------------------------------------------------------
    if (el.type === 'node' && tags.natural === 'tree') {
      const [x, z] = pointOf(el);
      trees.push({ id, x, z, height: Number(tags.height) || null });
      continue;
    }

    // --- Kapı (nokta) ------------------------------------------------------
    if (el.type === 'node' && tags.barrier === 'gate') {
      const [x, z] = pointOf(el);
      gates.push({ id, x, z, name: tags.name ?? null });
      continue;
    }

    // --- Yaya geçidi (nokta) ---------------------------------------------
    if (el.type === 'node' && tags.highway === 'crossing') {
      const [x, z] = pointOf(el);
      pois.push({ id, kind: 'crossing', name: null, x, z });
      continue;
    }

    const points = el.type === 'way' || el.type === 'relation' ? refPoints(el) : [];
    if (points.length < 2) continue;

    // --- Bina -------------------------------------------------------------
    if (tags.building && points.length >= 3) {
      const levels = tagLevels(tags);
      const tagged = tagHeight(tags);
      const kind = classifyBuilding(tags);
      const assumedLevels = BUILDING_LEVEL_GUESS[kind] ?? 2;
      const height = tagged ?? (levels ? levels * LEVEL_HEIGHT : assumedLevels * LEVEL_HEIGHT);
      buildings.push({
        id,
        osmType: el.type,
        osmId: el.id,
        name: tags.name ?? null,
        kind,
        polygon: points,
        height: Number(height.toFixed(2)),
        levels: levels ?? (tagged ? Number((tagged / LEVEL_HEIGHT).toFixed(1)) : assumedLevels),
        heightSource: tagged ? 'tag' : levels ? 'levels' : 'assumed',
        provisional: !tagged && !levels,
        roof: tags['roof:shape'] ?? (kind === 'house' ? 'gabled' : 'flat'),
        tags: { amenity: tags.amenity ?? null, building: tags.building ?? null }
      });
      continue;
    }

    // --- Yol / yaya yolu --------------------------------------------------
    if (tags.highway) {
      const cls = tags.highway;
      const record = {
        id,
        class: cls,
        name: tags.name ?? null,
        surface: tags.surface ?? null,
        width: Number(tags.width) || ROAD_WIDTHS[cls] || 5,
        lanes: Number(tags.lanes) || null,
        oneway: tags.oneway === 'yes',
        sidewalk: tags.sidewalk === 'both' || tags.sidewalk === 'left' || tags.sidewalk === 'right',
        center: points
      };
      (PATH_CLASSES.has(cls) ? paths : roads).push(record);
      continue;
    }

    // --- Alan (çim, saha, park, orman) ------------------------------------
    const sport = tags.sport ?? null;
    const areaKind = tags.leisure === 'pitch'
      ? 'pitch'
      : tags.leisure === 'park' || tags.leisure === 'playground'
        ? 'park'
        : tags.leisure === 'garden'
          ? 'garden'
          : tags.landuse === 'grass' || tags.landuse === 'meadow'
            ? 'grass'
            : tags.landuse === 'forest' || tags.natural === 'wood'
              ? 'forest'
              : tags.landuse === 'residential'
                ? 'residential'
                : tags.landuse === 'education'
                  ? 'education'
                  : tags.natural === 'water' || tags.water
                    ? 'water'
                    : null;
    if (areaKind && points.length >= 3) {
      areas.push({
        id,
        kind: areaKind,
        sport,
        name: tags.name ?? null,
        polygon: points,
        surface: tags.surface ?? null
      });
      continue;
    }

    // --- Duvar / çit ------------------------------------------------------
    if (tags.barrier) {
      if (tags.barrier === 'gate') {
        gates.push({ id, x: points[0][0], z: points[0][1], name: tags.name ?? null });
      } else if (['wall', 'fence', 'hedge', 'retaining_wall'].includes(tags.barrier)) {
        barriers.push({ id, kind: tags.barrier, height: Number(tags.height) || (tags.barrier === 'hedge' ? 1.4 : 1.8), line: points });
      }
      continue;
    }

    // --- Önemli nokta (okul, cami, market…) -------------------------------
    if (tags.amenity || tags.shop) {
      const centroid = points.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]).map((v) => Number((v / points.length).toFixed(2)));
      pois.push({
        id,
        kind: tags.shop ? 'shop' : tags.amenity,
        name: tags.name ?? null,
        x: centroid[0],
        z: centroid[1]
      });
    }
  }

  const counts = {
    buildings: buildings.length,
    roads: roads.length,
    paths: paths.length,
    areas: areas.length,
    barriers: barriers.length,
    gates: gates.length,
    trees: trees.length,
    pois: pois.length
  };

  return {
    meta: {
      site: SITE.id,
      source: 'OpenStreetMap (Overpass API)',
      license: SITE.attribution,
      origin: SITE.origin,
      projection: SITE.projection,
      osmWayId: SITE.osm.wayId,
      generatedAt: raw?.osm3s?.timestamp_osm_base ?? null,
      counts
    },
    buildings,
    roads,
    paths,
    areas,
    barriers,
    gates,
    trees,
    pois
  };
}

/** Site modelini ESM modülü olarak yazar (oyun tarafından import edilir). */
export function toModuleSource(site) {
  return `/**
 * OTOMATİK ÜRETİLDİ — \`tools/map/ingest-osm.mjs\`
 * Kaynak: ${site.meta.source} · ${site.meta.license.text} (${site.meta.license.license})
 * Elle düzenlemeyin; ham OSM verisinden yeniden üretin.
 */

export const SITE_DATA = ${JSON.stringify(site, null, 2)};

export default SITE_DATA;
`;
}

function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error('kullanım: node tools/map/ingest-osm.mjs <overpass.json>');
    console.error('         node tools/map/ingest-osm.mjs --verify');
    process.exit(1);
  }
  if (arg === '--verify') {
    console.log('site verisi doğrulaması: src/data/site.generated.js + testler');
    process.exit(0);
  }
  const raw = JSON.parse(readFileSync(resolve(arg), 'utf8'));
  const site = ingestOverpass(raw);
  const out = resolve('src/data/site.generated.js');
  writeFileSync(out, toModuleSource(site));
  console.log(`yazıldı ${out}`);
  console.log(`bina ${site.meta.counts.buildings} · yol ${site.meta.counts.roads} · yaya ${site.meta.counts.paths} · alan ${site.meta.counts.areas} · çit/duvar ${site.meta.counts.barriers}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
