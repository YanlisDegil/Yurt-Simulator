#!/usr/bin/env node
/**
 * YAYIN DERLEMESİ — `dist/` klasörüne yayına hazır site üretir.
 *
 * Neden ayrı derleme?
 *  - Kaynak ağacındaki göreli import'lar Node testleri tarafından doğrudan
 *    çalıştırılabilir olmalı (?v= sorgusu Node çözümlemesini bozar).
 *  - Yayın kopyasında ise tarayıcı önbelleğini kırmak için HTML ana modülü,
 *    import map ve TÜM göreli import'lar aynı CACHE_TAG etiketini taşımalı.
 *
 * Kullanım: `npm run build` → dist/
 */

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname, relative, extname } from 'node:path';

const root = resolve('.');
const dist = join(root, 'dist');
const configSource = readFileSync(join(root, 'src/config.js'), 'utf8');
const tagMatch = configSource.match(/CACHE_TAG\s*=\s*'([^']+)'/);
if (!tagMatch) {
  console.error('CACHE_TAG bulunamadı (src/config.js)');
  process.exit(1);
}
const tag = tagMatch[1];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const COPY_DIRS = ['src', 'vendor', 'public', 'denetim', 'docs'];
const COPY_FILES = ['index.html', 'styles.css', 'legacy.html', 'README.md', '.nojekyll'];

function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from)) {
    const source = join(from, entry);
    const target = join(to, entry);
    const stat = statSync(source);
    if (stat.isDirectory()) {
      copyTree(source, target);
    } else if (entry.endsWith('.js')) {
      const text = readFileSync(source, 'utf8').replace(
        /(\bfrom\s*|\bimport\s*)(['"])(\.{1,2}\/[^'"?]+)\2/g,
        (_whole, keyword, quote, specifier) => `${keyword}${quote}${specifier}?v=${tag}${quote}`
      );
      writeFileSync(target, text);
    } else {
      copyFileSync(source, target);
    }
  }
}

for (const dir of COPY_DIRS) {
  const source = join(root, dir);
  try {
    if (statSync(source).isDirectory()) copyTree(source, join(dist, dir));
  } catch {
    /* dizin yok — atla */
  }
}

for (const file of COPY_FILES) {
  const source = join(root, file);
  try {
    if (!statSync(source).isFile()) continue;
  } catch {
    continue;
  }
  if (extname(file) === '.html') {
    const text = readFileSync(source, 'utf8')
      .replace(/(src="\.\/[^"?]+)(\?v=[^"]*)?(")/g, `$1?v=${tag}$3`)
      .replace(/(href="\.\/[^"]*\.css)(\?v=[^"]*)?(")/g, `$1?v=${tag}$3`)
      .replace(/(\.\/vendor\/three\/three\.module\.js)(\?v=[^"]*)?(")/g, `$1?v=${tag}$3`);
    writeFileSync(join(dist, file), text);
  } else {
    copyFileSync(source, join(dist, file));
  }
}

writeFileSync(join(dist, '.nojekyll'), '');

console.log(`Yayın derlemesi tamam: dist/ (CACHE_TAG = ${tag})`);
console.log(`İçerik: ${relative(root, dist)}`);
