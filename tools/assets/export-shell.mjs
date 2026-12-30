#!/usr/bin/env node
/**
 * KABUK (SHELL) DIŞA AKTARIMI — Blender köprüsü.
 *
 * Amaç: mimari kabuğu (katlar, duvarlar, döşemeler, merdivenler, korkuluklar,
 * süpürgelikler) Blender'da düzenlenebilir tek bir JSON belgesine yazmak. Belge
 * `tools/blender/build_shell.py` tarafından okunur ve bpy ile birebir aynı ölçüde
 * kurulur. Böylece "Blender'da modelleme" yolu, tarayıcıdaki prosedürel geometriyle
 * aynı kaynaktan beslenir.
 *
 * Belge kasıtlı olarak **özet**tir (parça parça 3.700 kutu değil): duvar eksenleri,
 * açıklıklar, basamak dikdörtgenleri ve süpürgelik aralıkları. Blender tarafı
 * kutuları bu ölçülerden üretir.
 *
 * Kullanım:
 *   node tools/assets/export-shell.mjs           # yaz
 *   node tools/assets/export-shell.mjs --check   # yazmadan karşılaştır
 */

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPlan } from '../../src/world/plan.js';
import { assembleWorld } from '../../src/world/assemble.js';
import { PALETTE } from '../../src/render/palette.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
export const SHELL_DIR = join(root, 'public', 'models', 'shell');
export const SHELL_FILE = join(SHELL_DIR, 'shell-parts.json');

/** Kabukta kullanılan malzemeler (Blender tarafı yalnız bunları kurar). */
export const SHELL_MATERIALS = Object.freeze([
  'wall',
  'wallAccent',
  'wallAccentWarm',
  'facade',
  'ceiling',
  'concrete',
  'stone',
  'stairTread',
  'stairRiser',
  'woodDark',
  'metal',
  'trim',
  'vinyl',
  'terrazzo',
  'tile',
  'grass',
  'asphalt',
  'roof',
  'glass',
  'lightPanel'
]);

const SKIRTING_HEIGHT = 0.09;
const SKIRTING_THICKNESS = 0.018;

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function rectOf(rect) {
  return { minX: round(rect.minX), minZ: round(rect.minZ), maxX: round(rect.maxX), maxZ: round(rect.maxZ) };
}

/**
 * Süpürgelik aralıklarını dünyadan okur: görsel parçalardan `trim` + 9 cm
 * yüksekliğindeki kutular seçilir, eksene göre sadeleştirilir. Böylece Blender
 * çıktısı ile tarayıcı aynı bordür yerleşimini kullanır.
 */
function skirtingFromWorld(world) {
  const segments = [];
  for (const part of world.parts) {
    if (part.mat !== 'trim' || part.kind !== 'box') continue;
    if (Math.abs(part.s[1] - SKIRTING_HEIGHT) > 1e-6) continue;
    const along = part.s[0] >= part.s[2] ? 'x' : 'z';
    const y = round(part.c[1] - part.s[1] / 2); // taban kotu
    segments.push({
      dir: along,
      line: round(along === 'x' ? part.c[2] : part.c[0]),
      center: round(along === 'x' ? part.c[0] : part.c[2]),
      length: round(along === 'x' ? part.s[0] : part.s[2]),
      elevation: y,
      height: SKIRTING_HEIGHT,
      thickness: SKIRTING_THICKNESS
    });
  }
  return segments.sort(
    (a, b) => a.elevation - b.elevation || a.dir.localeCompare(b.dir) || a.line - b.line || a.center - b.center
  );
}

export function buildShellDocument() {
  const plan = buildPlan();
  const world = assembleWorld(plan);

  const palette = {};
  for (const key of SHELL_MATERIALS) {
    const hex = PALETTE[key];
    if (hex === undefined) throw new Error(`Palette eksik: ${key}`);
    palette[key] = hex;
  }

  const floors = plan.floors.map((floor) => ({
    id: floor.id,
    label: floor.label,
    elevation: round(floor.elevation),
    height: round(floor.height),
    rooms: floor.rooms.map((room) => ({
      id: room.id,
      name: room.name,
      kind: room.kind,
      rects: (room.rects || []).map(rectOf)
    })),
    slabs: floor.slabs.map((slab) => ({
      cellId: slab.cellId,
      material: slab.floorMaterial,
      rect: rectOf(slab.rect)
    }))
  }));

  const walls = plan.walls.map((wall) => ({
    id: wall.id,
    dir: wall.dir,
    line: round(wall.line),
    start: round(Math.min(wall.start, wall.end)),
    end: round(Math.max(wall.start, wall.end)),
    thickness: round(wall.thickness),
    elevation: round(wall.elevation),
    height: round(wall.height),
    exterior: Boolean(wall.exterior),
    material: wall.exterior ? 'facade' : 'wall',
    openings: wall.openings.map((opening) => ({
      kind: opening.kind,
      start: round(opening.start),
      end: round(opening.end),
      sill: round(opening.sill || 0),
      header: round(opening.header || 0)
    }))
  }));

  const stairs = plan.stairs.map((stair) => ({
    id: stair.id,
    lowerFloor: stair.lowerFloor,
    lowerElevation: round(stair.lowerElevation),
    upperElevation: round(stair.upperElevation),
    totalRise: round(stair.totalRise),
    runLength: round(stair.runLength),
    strip: rectOf(stair.strip.rect),
    landing: { rect: rectOf(stair.landing.rect), topY: round(stair.landing.topY) },
    parapet: { rect: rectOf(stair.parapet.rect), topY: round(stair.parapet.topY) },
    steps: stair.steps.map((step) => ({
      flight: step.flight,
      index: step.index,
      topY: round(step.topY),
      rect: rectOf(step.rect)
    }))
  }));

  const guards = (plan.guards || []).map((guard) => ({
    floorId: guard.floorId,
    elevation: round(guard.elevation),
    height: round(guard.height),
    rect: rectOf(guard.rect)
  }));

  return {
    schema: 'yurt-shell/1',
    units: 'meters',
    up: 'Y',
    generatedBy: 'tools/assets/export-shell.mjs',
    notes: [
      'Kabuk parçaları ölçü olarak tarayıcıdaki prosedürel geometriyle aynıdır.',
      'Blender betiği (tools/blender/build_shell.py) kutuları bu belgeden üretir.',
      'Süpürgelik yüksekliği 0.09 m, kalınlığı 0.018 m; zemin kaplamasının 1 mm üstünde başlar.',
      'Duvar üstleri üst kat zemin kaplamasının 2.1 cm altında biter (z-fighting önlemi).'
    ],
    materialKeys: SHELL_MATERIALS,
    palette,
    site: {
      xMin: round(plan.site.xMin),
      xMax: round(plan.site.xMax),
      zMin: round(plan.site.zMin),
      zMax: round(plan.site.zMax),
      southBlockZ: round(plan.site.southBlockZ),
      terrainTop: -0.06
    },
    stats: {
      floors: floors.length,
      rooms: floors.reduce((sum, floor) => sum + floor.rooms.length, 0),
      walls: walls.length,
      openings: walls.reduce((sum, wall) => sum + wall.openings.length, 0),
      stairs: stairs.length,
      steps: stairs.reduce((sum, stair) => sum + stair.steps.length, 0),
      guards: guards.length,
      skirtingSegments: skirtingFromWorld(world).length,
      worldParts: world.parts.length
    },
    floors,
    walls,
    stairs,
    guards,
    skirting: {
      height: SKIRTING_HEIGHT,
      thickness: SKIRTING_THICKNESS,
      segments: skirtingFromWorld(world)
    }
  };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const doc = buildShellDocument();
  const serialized = `${JSON.stringify(doc)}\n`;
  if (checkOnly) {
    if (!existsSync(SHELL_FILE)) throw new Error(`Eksik dosya: ${SHELL_FILE}`);
    if (readFileSync(SHELL_FILE, 'utf8') !== serialized) {
      throw new Error(`Güncel değil: ${SHELL_FILE} (npm run assets:build)`);
    }
    console.log(`Doğrulandı: ${SHELL_FILE} · ${doc.stats.walls} duvar · ${doc.stats.steps} basamak`);
    return;
  }
  mkdirSync(SHELL_DIR, { recursive: true });
  writeFileSync(SHELL_FILE, serialized);
  console.log(
    `Yazıldı: ${SHELL_FILE} · ${(serialized.length / 1024).toFixed(1)} KB · ` +
      `${doc.stats.floors} kat · ${doc.stats.walls} duvar · ${doc.stats.stairs} merdiven · ` +
      `${doc.stats.steps} basamak · ${doc.stats.skirtingSegments} süpürgelik`
  );
}

if (process.argv[1] && process.argv[1].endsWith('export-shell.mjs')) {
  main();
}
