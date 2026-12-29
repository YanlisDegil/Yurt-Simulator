#!/usr/bin/env node
/**
 * Geliştirme sunucusu — bağımlılıksız statik sunucu.
 *
 * - 0.0.0.0 üzerine bağlanır (uzak önizleme / tünel uyumlu).
 * - Doğru MIME türleri (.mjs, .js, .glb, .wasm).
 * - Geliştirme sırasında önbelleğe almayı engeller (Cache-Control: no-store).
 * - Dizin isteklerinde index.html döner.
 */

import { createServer } from 'node:http';
import { createReadStream, statSync, existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const root = resolve(process.argv[3] || '.');
const port = Number(process.argv[2] || process.env.PORT || 4173);
const host = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon'
};

function safePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const relative = normalize(decoded).replace(/^([/\\])+/, '');
  const target = join(root, relative);
  if (!target.startsWith(root + sep) && target !== root) return null;
  return target;
}

const server = createServer((request, response) => {
  try {
    const urlPath = request.url || '/';
    let target = safePath(urlPath);
    if (!target) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    if (existsSync(target) && statSync(target).isDirectory()) {
      target = join(target, 'index.html');
    }
    if (!existsSync(target)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bulunamadı: ' + urlPath);
      return;
    }
    const stat = statSync(target);
    response.writeHead(200, {
      'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    });
    createReadStream(target).pipe(response);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Sunucu hatası: ' + error.message);
  }
});

server.listen(port, host, () => {
  console.log(`Yurt Simülatör → http://${host}:${port}/`);
  console.log(`Kök dizin: ${root}`);
});
