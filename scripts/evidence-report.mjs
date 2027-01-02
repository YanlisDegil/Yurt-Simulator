#!/usr/bin/env node
/**
 * KANIT DEFTERİ DENETİMİ (ALAN 03)
 *
 * `docs/evidence.md` içindeki iddiaları denetler:
 *   - yedi zorunlu ekran görüntüsü satırı var mı, dosya adları tekil mi,
 *   - "VAR" denen görüntü gerçekten `docs/evidence/screenshots/` altında mı,
 *   - TARAYICI/CİHAZ sınıfı iddiaların arkasında dosya/not var mı,
 *   - sürüm kayıtlarında commit, workflow run ve test özeti dolu mu.
 *
 * HTTP 200 tek başına "grafikler doğrulandı" sayılmaz; bu betik böyle bir cümleyi
 * raporda yakalarsa hata verir.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EVIDENCE_PATH = path.join(ROOT, 'docs/evidence.md');
export const SHOT_DIR = path.join(ROOT, 'docs/evidence/screenshots');
export const REQUIRED_SHOTS = [
  '01-giris.png',
  '02-yemekhane.png',
  '03-kat2-koridor.png',
  '04-etut.png',
  '05-oda-102.png',
  '06-bodrum.png',
  '07-diyalog.png',
];
export const CLASSES = ['KOD-TESTLİ', 'TARAYICI-TESTLİ', 'CİHAZ-TESTLİ', 'DOĞRULANMAMIŞ'];

/** Markdown tablolarını `{headers, rows}` olarak döndürür (başlık satırına göre). */
export function parseTables(markdown) {
  const tables = [];
  const lines = markdown.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].startsWith('|') || !/^\|[\s:|-]+\|$/.test(lines[i + 1] ?? '')) continue;
    const headers = lines[i]
      .split('|')
      .slice(1, -1)
      .map((h) => h.trim().replace(/^`|`$/g, ''));
    const rows = [];
    for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j += 1) {
      const cells = lines[j]
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim().replace(/^`|`$/g, ''));
      rows.push(Object.fromEntries(headers.map((h, k) => [h, cells[k] ?? ''])));
    }
    tables.push({ headers, rows });
    i += rows.length + 1;
  }
  return tables;
}

export function tableWith(tables, ...headerNames) {
  return tables.find((t) => headerNames.every((h) => t.headers.includes(h)));
}

/** Kanıt belgesini denetler; `problems` boşsa belge tutarlıdır. */
export function auditEvidence({ markdown, shotDir = SHOT_DIR } = {}) {
  const md = markdown ?? readFileSync(EVIDENCE_PATH, 'utf8');
  const tables = parseTables(md);
  const problems = [];

  const shots = tableWith(tables, 'Dosya', 'Durum');
  if (!shots) problems.push('ekran görüntüsü tablosu bulunamadı');
  else {
    const names = shots.rows.map((r) => r['Dosya']);
    for (const required of REQUIRED_SHOTS) {
      if (!names.includes(required)) problems.push(`zorunlu görüntü satırı yok: ${required}`);
    }
    if (new Set(names).size !== names.length) problems.push('görüntü dosya adları yineleniyor');
    for (const row of shots.rows) {
      const exists = existsSync(path.join(shotDir, row['Dosya']));
      const status = (row['Durum'] ?? '').toUpperCase();
      if (status === 'VAR' && !exists) problems.push(`${row['Dosya']}: VAR deniyor ama dosya yok`);
      if (status === 'YOK' && exists) problems.push(`${row['Dosya']}: dosya var ama durum YOK`);
      if (!['VAR', 'YOK'].includes(status)) problems.push(`${row['Dosya']}: geçersiz durum "${row['Durum']}"`);
    }
  }

  const claims = tableWith(tables, 'Sınıf', 'Kanıt');
  if (!claims) problems.push('kanıt sınıfı tablosu bulunamadı');
  else {
    for (const row of claims.rows) {
      const cls = row['Sınıf'];
      if (!CLASSES.includes(cls)) problems.push(`geçersiz kanıt sınıfı: ${cls}`);
      if (cls === 'TARAYICI-TESTLİ' || cls === 'CİHAZ-TESTLİ') {
        const evidence = row['Kanıt'] ?? '';
        const files = evidence.match(/[\w./-]+\.(png|jpg|md)/g) ?? [];
        if (!files.length) problems.push(`${cls} satırında dosya kanıtı yok: ${row['Paket']}`);
        for (const f of files) {
          if (!existsSync(path.join(ROOT, f))) problems.push(`kanıt dosyası bulunamadı: ${f}`);
        }
      }
    }
  }

  const releases = tableWith(tables, 'Sürüm', 'Workflow run');
  if (!releases) problems.push('sürüm kayıt tablosu bulunamadı');
  else {
    for (const row of releases.rows) {
      for (const field of ['Commit', 'Workflow run', 'Test özeti', 'URL']) {
        if (!row[field] || row[field] === '—') problems.push(`${row['Sürüm']}: ${field} boş`);
      }
    }
  }

  if (/HTTP 200[^\n]*(grafik|görsel)[^\n]*doğrula/i.test(md) && !/doğrulamaz|kanıtlamaz/i.test(md)) {
    problems.push('"HTTP 200 ⇒ grafikler doğrulandı" ifadesi kanıt standardını ihlal ediyor');
  }

  return { problems, shots: shots?.rows.length ?? 0, claims: claims?.rows.length ?? 0, releases: releases?.rows.length ?? 0 };
}

export function listShots(dir = SHOT_DIR) {
  try {
    return readdirSync(dir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  } catch {
    return [];
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const result = auditEvidence();
  console.log(
    `kanıt defteri: ${result.shots} görüntü satırı · ${result.claims} iddia · ${result.releases} sürüm kaydı · ` +
      `${listShots().length} gerçek görüntü dosyası`
  );
  for (const p of result.problems) console.error(`✘ ${p}`);
  if (!result.problems.length) console.log('✔ kanıt defteri tutarlı');
  if (process.argv.includes('--check') && result.problems.length) process.exitCode = 1;
}
