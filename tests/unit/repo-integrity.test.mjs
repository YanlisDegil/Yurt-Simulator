import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  auditRepo,
  readBaseline,
  readThreeRevision,
  readVersionTags,
} from '../../scripts/repo-integrity.mjs';

/**
 * ALAN 02 — KAYNAK SÜRÜMÜ VE DEPO BÜTÜNLÜĞÜ
 *
 * Denetim, sürüm etiketi ile import map'in ayrışmasını (tarayıcıda eski modül
 * önbelleği) ve vendor three revizyonunun sessizce değişmesini yakalar.
 */

const realBaseline = readBaseline();

function fixture({ version = realBaseline.version, cacheTag = realBaseline.cacheTag, htmlTag = cacheTag, three = realBaseline.threeRevision, pkgVersion = realBaseline.packageVersion } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'yurt-repo-'));
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  mkdirSync(path.join(dir, 'vendor/three'), { recursive: true });
  mkdirSync(path.join(dir, 'docs'), { recursive: true });
  writeFileSync(
    path.join(dir, 'src/config.js'),
    `export const VERSION = '${version}';\nexport const CACHE_TAG = '${cacheTag}';\n`
  );
  writeFileSync(
    path.join(dir, 'vendor/three/three.core.js'),
    `const REVISION = '${three}';\n`
  );
  writeFileSync(
    path.join(dir, 'index.html'),
    `<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js?v=${htmlTag}"}}</script>`
  );
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: pkgVersion }));
  writeFileSync(path.join(dir, 'docs/repo-baseline.json'), JSON.stringify(realBaseline));
  return dir;
}

test('baseline gerçek depoyla uyuşuyor', () => {
  assert.match(realBaseline.mainCommit, /^[0-9a-f]{40}$/);
  assert.match(realBaseline.version, /^2026\.\d{2}\.\d{2}-r\d+$/);
  // örn. 2026.12.30-r8 → yurt-2026-12-30-r8 (nokta → tire)
  const expected = 'yurt-' + realBaseline.version.split('.').join('-');
  assert.equal(realBaseline.cacheTag, expected);
  assert.equal(realBaseline.threeRevision, '188');
});

test('gerçek depoda denetim temiz', () => {
  const result = auditRepo();
  assert.deepEqual(result.problems, [], result.problems.join('\n'));
  assert.equal(result.config.version, realBaseline.version);
  assert.equal(result.three, realBaseline.threeRevision);
});

test('sürüm etiketi import map ile ayrışırsa hata', () => {
  const dir = fixture({ htmlTag: 'yurt-eski-tag' });
  const result = auditRepo({ root: dir });
  assert.ok(result.problems.some((p) => p.includes('CACHE_TAG')), result.problems.join('\n'));
});

test('vendor three revizyonu sessizce değişirse hata', () => {
  const dir = fixture({ three: '187' });
  const result = auditRepo({ root: dir });
  assert.ok(result.problems.some((p) => p.includes('REVISION')));
});

test('bozuk config kaynağı null döner, çökmez', () => {
  assert.deepEqual(readVersionTags('export const X = 1;'), { version: null, cacheTag: null });
  assert.equal(readThreeRevision('const Y = 2;'), null);
});

test('denetim raporu okunabilir markdown üretir', () => {
  const report = readFileSync(new URL('../../docs/audit/repo-integrity.md', import.meta.url), 'utf8');
  assert.ok(report.includes('Depo bütünlüğü denetimi'));
  assert.ok(report.includes(realBaseline.cacheTag));
  assert.ok(report.includes('| CACHE_TAG'));
});
