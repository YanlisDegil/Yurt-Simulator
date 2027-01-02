#!/usr/bin/env node
/**
 * YOL HARİTASI DURUM DENETİMİ (ALAN 01)
 *
 * `docs/roadmap.md` tek ilerleme kaydıdır. Bu betik:
 *   1. tabloyu ayrıştırır,
 *   2. 56 alanın tamamının bulunduğunu ve numaraların 01…56 olduğunu doğrular,
 *   3. durum kodlarının sözlükte olduğunu,
 *   4. TAMAM/KISMEN satırlarında kanıt bulunduğunu,
 *   5. özet sayıları yazdırır.
 *
 * Kullanım: `node scripts/plan-status.mjs` (özet) · `--json` (makine okunur)
 *           `--check` (kural ihlalinde çıkış kodu 1)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROADMAP_PATH = path.join(ROOT, 'docs/roadmap.md');
export const STATUSES = ['TAMAM', 'KISMEN', 'AÇIK', 'BLOKE'];
export const MODULE_COUNT = 56;

/** Markdown tablosunu alan kayıtlarına çevirir. */
export function parseRoadmap(markdown) {
  const rows = [];
  const lines = markdown.split(/\r?\n/);
  let inTable = false;
  for (const line of lines) {
    if (!line.startsWith('|')) {
      inTable = false;
      continue;
    }
    if (/^\|\s*#\s*\|/.test(line)) {
      inTable = true;
      continue;
    }
    if (!inTable || /^\|\s*-{2,}/.test(line)) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length < 4) continue;
    const id = Number(cells[0]);
    if (!Number.isInteger(id)) continue;
    rows.push({ id, title: cells[1], status: cells[2], evidence: cells[3] });
  }
  return rows;
}

/** Kurallara uymayan satırları döndürür; boş dizi = sağlıklı tablo. */
export function validateRoadmap(rows) {
  const problems = [];
  if (rows.length !== MODULE_COUNT) {
    problems.push(`satır sayısı ${rows.length}, beklenen ${MODULE_COUNT}`);
  }
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.id)) problems.push(`yinelenen alan numarası: ${row.id}`);
    seen.add(row.id);
    if (!STATUSES.includes(row.status)) {
      problems.push(`${row.id}: geçersiz durum "${row.status}"`);
    }
    if (row.status !== 'AÇIK' && (!row.evidence || row.evidence === '—')) {
      problems.push(`${row.id}: ${row.status} satırında kanıt yok`);
    }
    if (!row.title) problems.push(`${row.id}: başlık boş`);
  }
  for (let n = 1; n <= MODULE_COUNT; n += 1) {
    if (!seen.has(n)) problems.push(`eksik alan: ${n}`);
  }
  return problems;
}

export function summarize(rows) {
  const counts = { TAMAM: 0, KISMEN: 0, AÇIK: 0, BLOKE: 0 };
  for (const row of rows) counts[row.status] += 1;
  const total = rows.length;
  const done = total ? Math.round(((counts.TAMAM + counts.KISMEN * 0.5) / total) * 100) : 0;
  return { total, ...counts, done };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const rows = parseRoadmap(readFileSync(ROADMAP_PATH, 'utf8'));
  const problems = validateRoadmap(rows);
  const summary = summarize(rows);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ summary, problems, rows }, null, 2));
  } else {
    console.log(
      `Yol haritası: ${summary.total} alan · ${summary.TAMAM} tamam · ${summary.KISMEN} kısmen · ` +
        `${summary.AÇIK} açık · ${summary.BLOKE} bloke · ağırlıklı ilerleme %${summary.done}`
    );
    if (problems.length) {
      console.error(`\n${problems.length} sorun:`);
      for (const p of problems) console.error(` - ${p}`);
    }
  }
  if (process.argv.includes('--check') && problems.length) process.exitCode = 1;
}
