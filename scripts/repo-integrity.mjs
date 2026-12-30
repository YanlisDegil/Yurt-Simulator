#!/usr/bin/env node
/**
 * DEPO BÜTÜNLÜĞÜ ÖN KONTROLÜ (ALAN 02)
 *
 * Amaç: eski bir ZIP ya da farklı bir dal üzerinde çalışıp ana sürümün üzerine
 * yazmayı önlemek. Denetim her seferinde main'in SHA'sını, sürüm etiketlerini ve
 * vendor/three revizyonunu `docs/repo-baseline.json` ile karşılaştırır.
 *
 * Kullanım:
 *   node scripts/repo-integrity.mjs            # özet yazdır
 *   node scripts/repo-integrity.mjs --check    # uyuşmazlıkta çıkış kodu 1
 *   node scripts/repo-integrity.mjs --write    # docs/audit/repo-integrity.md üret
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(ROOT, 'docs/repo-baseline.json');
const REPORT = path.join(ROOT, 'docs/audit/repo-integrity.md');

export function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

export function readBaseline(file = BASELINE) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** config.js içindeki sürüm etiketlerini okur (Three.js/DOM gerektirmez). */
export function readVersionTags(source) {
  const version = /export const VERSION = '([^']+)'/.exec(source)?.[1] ?? null;
  const cacheTag = /export const CACHE_TAG = '([^']+)'/.exec(source)?.[1] ?? null;
  return { version, cacheTag };
}

export function readThreeRevision(source) {
  return /const REVISION = '([^']+)'/.exec(source)?.[1] ?? null;
}

/**
 * Tüm denetimleri çalıştırır. `problems` boşsa depo tutarlıdır.
 * `context.allowedBranchPrefix` dışındaki bir dalda çalışmak uyarı üretir, hata değil.
 */
export function auditRepo({ root = ROOT, baseline } = {}) {
  const b = baseline ?? readBaseline(path.join(root, 'docs/repo-baseline.json'));
  const config = readVersionTags(readFileSync(path.join(root, 'src/config.js'), 'utf8'));
  const three = readThreeRevision(readFileSync(path.join(root, 'vendor/three/three.core.js'), 'utf8'));
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const problems = [];
  const warnings = [];

  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  const head = git(['rev-parse', 'HEAD']);
  const mainSha = git(['rev-parse', 'main']);
  const dirty = git(['status', '--porcelain']);

  if (config.version !== b.version) {
    problems.push(`config VERSION "${config.version}" ≠ baseline "${b.version}"`);
  }
  if (config.cacheTag !== b.cacheTag) {
    problems.push(`config CACHE_TAG "${config.cacheTag}" ≠ baseline "${b.cacheTag}"`);
  }
  if (three !== b.threeRevision) {
    problems.push(`vendor/three REVISION "${three}" ≠ baseline "${b.threeRevision}"`);
  }
  if (!html.includes(b.cacheTag)) {
    problems.push('index.html import haritası CACHE_TAG taşımıyor (tarayıcı eski modülü kullanır)');
  }
  if (pkg.version !== b.packageVersion) {
    problems.push(`package.json version "${pkg.version}" ≠ baseline "${b.packageVersion}"`);
  }
  if (mainSha && mainSha !== b.mainCommit) {
    warnings.push(
      `main SHA değişmiş: ${mainSha.slice(0, 12)} (baseline ${b.mainCommit.slice(0, 12)}) — farkları yeniden incele`
    );
  }
  if (b.allowedBranchPrefix && branch && !branch.startsWith(b.allowedBranchPrefix) && branch !== 'main') {
    warnings.push(`beklenmeyen dal: ${branch} (beklenen ${b.allowedBranchPrefix}…)`);
  }
  if (dirty.split('\n').filter(Boolean).some((l) => l.startsWith('??'))) {
    warnings.push('izlenmeyen dosya var — commit öncesi gözden geçir');
  }

  return { baseline: b, config, three, packageVersion: pkg.version, branch, head, mainSha, dirty, problems, warnings };
}

function toMarkdown(r, when = new Date().toISOString()) {
  const lines = [
    '# Depo bütünlüğü denetimi (ALAN 02)',
    '',
    `Üretim: ${when} · betik: \`scripts/repo-integrity.mjs\``,
    '',
    '## Git durumu',
    '',
    '```',
    `branch: ${r.branch}`,
    `head:   ${r.head}`,
    `main:   ${r.mainSha}`,
    '```',
    '',
    '### git status --porcelain',
    '',
    '```',
    r.dirty || '(temiz)',
    '```',
    '',
    '## Sürüm karşılaştırması',
    '',
    '| Alan | Baseline | Kaynak | Durum |',
    '|---|---|---|---|',
    `| VERSION | ${r.baseline.version} | ${r.config.version} | ${r.baseline.version === r.config.version ? '✔' : '✘'} |`,
    `| CACHE_TAG | ${r.baseline.cacheTag} | ${r.config.cacheTag} | ${r.baseline.cacheTag === r.config.cacheTag ? '✔' : '✘'} |`,
    `| three REVISION | ${r.baseline.threeRevision} | ${r.three} | ${r.baseline.threeRevision === r.three ? '✔' : '✘'} |`,
    `| package version | ${r.baseline.packageVersion} | ${r.packageVersion} | ${r.baseline.packageVersion === r.packageVersion ? '✔' : '✘'} |`,
    '',
    '## Bulgular',
    '',
    ...(r.problems.length ? r.problems.map((p) => `- ✘ ${p}`) : ['- ✔ hata yok']),
    ...r.warnings.map((w) => `- ⚠ ${w}`),
    '',
  ];
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const result = auditRepo();
  if (process.argv.includes('--write')) {
    mkdirSync(path.dirname(REPORT), { recursive: true });
    writeFileSync(REPORT, toMarkdown(result));
    console.log(`rapor yazıldı: ${path.relative(ROOT, REPORT)}`);
  }
  console.log(`dal: ${result.branch} · head: ${result.head.slice(0, 12)} · main: ${result.mainSha.slice(0, 12)}`);
  console.log(`sürüm: ${result.config.version} · cache: ${result.config.cacheTag} · three r${result.three}`);
  for (const p of result.problems) console.error(`✘ ${p}`);
  for (const w of result.warnings) console.log(`⚠ ${w}`);
  if (!result.problems.length) console.log('✔ depo bütünlüğü doğrulandı');
  if (process.argv.includes('--check') && result.problems.length) process.exitCode = 1;
}
