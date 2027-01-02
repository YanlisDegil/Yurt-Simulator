/**
 * DIŞ DÜNYA MONTAJI — site verisi → tek tutarlı dış dünya.
 *
 * `SITE.dataStatus === 'missing'` iken hiçbir geometri üretilmez; dönen nesne
 * `status: 'missing'` ve boş listelerle gelir. Bu, "veri yokken uydurma dünya
 * çizme" kuralının koddaki karşılığıdır.
 */

import { SITE } from '../../data/site-context.js';
import { SITE_DATA } from '../../data/site.generated.js';
import {
  DEFAULT_OPTIONS,
  buildBarrier,
  buildBuilding,
  buildChunks,
  chunkIndexOf as chunkIndexAt,
  lodFor,
  polygonBounds,
  polylineLength,
  ribbonFromCenterline,
  sideStrip
} from './geometry.js';

export * from './geometry.js';

function emptyWorld(reason) {
  return {
    status: 'missing',
    reason,
    attribution: SITE.attribution,
    origin: SITE.origin,
    counts: { buildings: 0, roads: 0, paths: 0, areas: 0, barriers: 0, gates: 0, trees: 0, pois: 0 },
    buildings: [],
    roads: [],
    paths: [],
    areas: [],
    barriers: [],
    gates: [],
    trees: [],
    pois: [],
    colliders: [],
    walkables: [],
    chunks: [],
    totals: { roadMeters: 0, pathMeters: 0, buildingArea: 0 }
  };
}

/**
 * @param {object} [siteData]  `src/data/site.generated.js` içeriği
 * @param {object} [options]   chunk/LOD ölçüleri
 */
export function buildExteriorWorld(siteData = SITE_DATA, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const hasData = siteData && Number(siteData?.meta?.counts?.buildings || 0) + Number(siteData?.meta?.counts?.roads || 0) > 0;
  if (!hasData) {
    return emptyWorld(
      SITE.dataStatus === 'missing'
        ? 'OSM verisi indirilemedi — dış dünya üretilmedi (bkz. docs/r29-dis-dunya-altyapisi.md)'
        : 'site.generated.js boş'
    );
  }

  const buildings = (siteData.buildings || []).map((b) => buildBuilding(b, opts));

  const roads = (siteData.roads || []).map((road) => {
    const ribbon = ribbonFromCenterline(road.center, road.width);
    const sidewalk = road.sidewalk
      ? {
          left: sideStrip(road.center, road.width, 1, opts.sidewalkWidth),
          right: sideStrip(road.center, road.width, -1, opts.sidewalkWidth),
          height: opts.curbHeight
        }
      : null;
    return {
      id: road.id,
      class: road.class,
      name: road.name,
      surface: road.surface,
      width: road.width,
      oneway: road.oneway,
      center: road.center,
      length: Number(polylineLength(road.center).toFixed(1)),
      ribbon,
      sidewalk,
      bounds: polygonBounds(road.center),
      walkable: true
    };
  });

  const paths = (siteData.paths || []).map((path) => ({
    id: path.id,
    class: path.class,
    name: path.name,
    width: path.width,
    center: path.center,
    length: Number(polylineLength(path.center).toFixed(1)),
    ribbon: ribbonFromCenterline(path.center, path.width),
    bounds: polygonBounds(path.center),
    walkable: true
  }));

  const areas = (siteData.areas || []).map((area) => ({
    ...area,
    bounds: polygonBounds(area.polygon),
    areaSize: Number(area.polygon ? 0 : 0)
  }));

  const barriers = (siteData.barriers || []).map((b) => buildBarrier(b, opts));

  const trees = (siteData.trees || []).map((tree) => ({
    id: tree.id,
    x: tree.x,
    z: tree.z,
    height: tree.height ?? 6,
    collider: {
      minX: tree.x - opts.treeCollider / 2,
      maxX: tree.x + opts.treeCollider / 2,
      minZ: tree.z - opts.treeCollider / 2,
      maxZ: tree.z + opts.treeCollider / 2,
      minY: 0,
      maxY: 6,
      tag: `tree:${tree.id}`
    }
  }));

  // Çarpışma: bina gövdeleri + çit/duvar segmentleri + ağaç gövdeleri.
  const colliders = [
    ...buildings.flatMap((b) => b.colliders),
    ...barriers.flatMap((b) => b.segments.map((s) => s.collider)),
    ...trees.map((t) => t.collider)
  ];

  // Yürünebilir yüzeyler: yollar, yaya yolları ve parsellerin zemini.
  const walkables = [
    ...roads.flatMap((r) => r.ribbon.map((q) => ({
      minX: Math.min(...q.corners.map((c) => c[0])),
      maxX: Math.max(...q.corners.map((c) => c[0])),
      minZ: Math.min(...q.corners.map((c) => c[1])),
      maxZ: Math.max(...q.corners.map((c) => c[1])),
      y: 0.02,
      tag: `road:${r.id}`
    }))),
    ...paths.flatMap((p) => p.ribbon.map((q) => ({
      minX: Math.min(...q.corners.map((c) => c[0])),
      maxX: Math.max(...q.corners.map((c) => c[0])),
      minZ: Math.min(...q.corners.map((c) => c[1])),
      maxZ: Math.max(...q.corners.map((c) => c[1])),
      y: 0.03,
      tag: `path:${p.id}`
    }))),
    ...areas.map((a) => ({ ...a.bounds, y: 0.0, tag: `area:${a.id}` }))
  ];

  // Bölgesel yükleme indeksi.
  const entries = [
    ...buildings.map((b) => ({ id: b.id, category: 'building', bounds: b.bounds })),
    ...roads.map((r) => ({ id: r.id, category: 'road', bounds: r.bounds })),
    ...paths.map((p) => ({ id: p.id, category: 'path', bounds: p.bounds })),
    ...areas.map((a) => ({ id: a.id, category: 'area', bounds: a.bounds })),
    ...barriers.map((b) => ({
      id: b.id,
      category: 'barrier',
      bounds: b.segments.reduce(
        (acc, s) => ({
          minX: Math.min(acc.minX, s.collider.minX),
          maxX: Math.max(acc.maxX, s.collider.maxX),
          minZ: Math.min(acc.minZ, s.collider.minZ),
          maxZ: Math.max(acc.maxZ, s.collider.maxZ)
        }),
        { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
      )
    })),
    ...trees.map((t) => ({ id: t.id, category: 'tree', bounds: t.collider }))
  ];

  const chunks = buildChunks(entries, opts.chunkSize);

  return {
    status: 'ready',
    reason: null,
    attribution: SITE.attribution,
    origin: SITE.origin,
    dataMeta: siteData.meta,
    counts: {
      buildings: buildings.length,
      roads: roads.length,
      paths: paths.length,
      areas: areas.length,
      barriers: barriers.length,
      gates: (siteData.gates || []).length,
      trees: trees.length,
      pois: (siteData.pois || []).length
    },
    buildings,
    roads,
    paths,
    areas,
    barriers,
    gates: siteData.gates || [],
    trees,
    pois: siteData.pois || [],
    colliders,
    walkables,
    chunks,
    totals: {
      roadMeters: Number(roads.reduce((sum, r) => sum + r.length, 0).toFixed(1)),
      pathMeters: Number(paths.reduce((sum, p) => sum + p.length, 0).toFixed(1)),
      buildingArea: Number(buildings.reduce((sum, b) => sum + b.area, 0).toFixed(1))
    }
  };
}

/** Bir dünya noktasının chunk’ı ve en yakın öğeler (yükleme/LOD için). */
export function queryExterior(world, x, z, radius = 80) {
  if (world.status !== 'ready') return { chunk: null, lodNear: [], lodFar: [] };
  const chunk = chunkIndexAt(x, z, DEFAULT_OPTIONS.chunkSize);
  const near = [];
  const far = [];
  for (const building of world.buildings) {
    const dx = Math.max(building.bounds.minX - x, 0, x - building.bounds.maxX);
    const dz = Math.max(building.bounds.minZ - z, 0, z - building.bounds.maxZ);
    const distance = Math.hypot(dx, dz);
    if (distance > radius) continue;
    (lodFor(distance) === 'near' ? near : far).push({ id: building.id, distance: Number(distance.toFixed(1)) });
  }
  return { chunk, lodNear: near, lodFar: far };
}
