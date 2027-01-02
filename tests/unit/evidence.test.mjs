import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  auditEvidence,
  parseTables,
  REQUIRED_SHOTS,
  CLASSES,
} from '../../scripts/evidence-report.mjs';

/**
 * ALAN 03 — CANLI SİTE VE KANIT STANDARDI
 *
 * Kanıt defteri, tarayıcı/cihaz iddialarını dosya olmadan kabul etmez ve
 * "HTTP 200 ⇒ grafikler doğrulandı" kestirmesini reddeder.
 */

const emptyDir = () => mkdtempSync(path.join(tmpdir(), 'yurt-shots-'));

const shotsTable = [
  '| # | Sahne | Dosya | Durum | Not |',
  '|---|---|---|---|---|',
  ...REQUIRED_SHOTS.map((f, i) => `| ${i + 1} | Sahne ${i + 1} | \`${f}\` | YOK | — |`),
].join('\n');

function doc({ claims = ['| 2026-12-30 | Test | KOD-TESTLİ | `npm test` 1/1 | — |'], shots = shotsTable, trailers = '' } = {}) {
  return [
    '| Tarih | Paket | Sınıf | Kanıt | Sınır |',
    '|---|---|---|---|---|',
    ...claims,
    '',
    shots,
    '',
    '| Sürüm | Commit | Workflow run | URL | Tarayıcı | Cihaz | Test özeti |',
    '|---|---|---|---|---|---|---|',
    '| r8 | d5c76ab | 52824056379 | https://example.test/ | yok | yok | test 1/1 |',
    trailers,
  ].join('\n');
}

test('tablo ayrıştırıcı hücrelerdeki kaçışları temizler', () => {
  const tables = parseTables('| A | B |\n|---|---|\n| `x` | 2 |');
  assert.deepEqual(tables[0].rows[0], { A: 'x', B: '2' });
});

test('sağlıklı belge denetimden geçer', () => {
  const result = auditEvidence({ markdown: doc(), shotDir: emptyDir() });
  assert.deepEqual(result.problems, [], result.problems.join('\n'));
  assert.equal(result.shots, REQUIRED_SHOTS.length);
});

test('eksik zorunlu görüntü satırı yakalanır', () => {
  const shortTable = shotsTable.split('\n').slice(0, -1).join('\n');
  const result = auditEvidence({ markdown: doc({ shots: shortTable }), shotDir: emptyDir() });
  assert.ok(result.problems.some((p) => p.includes(REQUIRED_SHOTS.at(-1))));
});

test('VAR denip dosya yoksa hata', () => {
  const lying = shotsTable.replace('| YOK |', '| VAR |');
  const result = auditEvidence({ markdown: doc({ shots: lying }), shotDir: emptyDir() });
  assert.ok(result.problems.some((p) => p.includes('VAR deniyor ama dosya yok')));
});

test('tarayıcı iddiası kanıt dosyası olmadan reddedilir', () => {
  const result = auditEvidence({
    markdown: doc({ claims: ['| 2026-12-30 | Görsel | TARAYICI-TESTLİ | chromium açıldı | — |'] }),
    shotDir: emptyDir(),
  });
  assert.ok(result.problems.some((p) => p.includes('dosya kanıtı yok')));
});

test('geçersiz kanıt sınıfı reddedilir', () => {
  const result = auditEvidence({
    markdown: doc({ claims: ['| 2026-12-30 | X | ÇALIŞIYOR | elle denedim | — |'] }),
    shotDir: emptyDir(),
  });
  assert.ok(result.problems.some((p) => p.includes('geçersiz kanıt sınıfı')));
  assert.ok(CLASSES.includes('DOĞRULANMAMIŞ'));
});

test('HTTP 200 ile grafik doğrulama kestirmesi reddedilir', () => {
  const result = auditEvidence({
    markdown: doc({ trailers: '\nHTTP 200 döndüğü için grafikler doğrulandı.' }),
    shotDir: emptyDir(),
  });
  assert.ok(result.problems.some((p) => p.includes('kanıt standardını ihlal')));
});

test('sürüm kaydında boş test özeti yakalanır', () => {
  const markdown = doc().replace('| test 1/1 |', '| — |');
  const result = auditEvidence({ markdown, shotDir: emptyDir() });
  assert.ok(result.problems.some((p) => p.includes('Test özeti boş')));
  const file = path.join(emptyDir(), 'x.png');
  writeFileSync(file, 'noop');
});
