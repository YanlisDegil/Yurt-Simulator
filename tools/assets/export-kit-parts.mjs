#!/usr/bin/env node
/**
 * KİT PARÇA DIŞA AKTARIMI — Blender hattının ve doğrulayıcıların okuduğu JSON.
 *
 * `public/models/kit/kit-parts.json` içinde her nesnenin kanonik ölçüleri,
 * parça listesi (şekil, malzeme, konum, ölçü, dönüş) ve üçgen bütçesi bulunur.
 * Blender betiği (`tools/blender/build_kit.py`) bu dosyayı okuyup aynı nesneleri
 * bpy ile kurar; böylece iki hat da **tek kaynaktan** beslenir.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KIT_BUILDERS, KIT_TYPES } from '../../src/world/kit.js';
import { PALETTE } from '../../src/render/palette.js';
import { KIT_DIMENSIONS } from './build-kit.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const outDir = join(root, 'public', 'models', 'kit');

export function buildKitPartsDocument() {
  const objects = KIT_TYPES.map((type) => {
    const dimensions = KIT_DIMENSIONS[type];
    const { parts } = KIT_BUILDERS[type]({ type, ...dimensions });
    return {
      type,
      dimensions,
      partCount: parts.length,
      parts: parts.map((part) => ({
        shape: part.shape,
        mat: part.mat,
        c: part.c,
        ...(part.shape === 'cyl' ? { r: part.r, rTop: part.rTop ?? part.r, h: part.h } : {}),
        ...(part.shape === 'sphere' ? { r: part.r, squash: part.squash ?? 1 } : {}),
        ...(part.shape === 'box' || !part.shape ? { s: part.s } : {}),
        ...(part.rot ? { rot: part.rot } : {})
      }))
    };
  });
  return {
    schema: 'yurt-kit/1',
    units: 'meters',
    up: 'Y',
    generatedBy: 'tools/assets/export-kit-parts.mjs',
    palette: PALETTE,
    objects
  };
}

function main() {
  mkdirSync(outDir, { recursive: true });
  const doc = buildKitPartsDocument();
  const target = join(outDir, 'kit-parts.json');
  writeFileSync(target, `${JSON.stringify(doc, null, 2)}\n`);
  const parts = doc.objects.reduce((sum, object) => sum + object.partCount, 0);
  console.log(`Yazıldı: ${target} · ${doc.objects.length} nesne · ${parts} parça`);
}

if (process.argv[1] && process.argv[1].endsWith('export-kit-parts.mjs')) {
  main();
}
