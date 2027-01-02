#!/usr/bin/env node
/**
 * OSM VERİ İNDİRME — Overpass API
 *
 * Kullanım:
 *   node tools/map/fetch-overpass.mjs            # 800 m yarıçap (varsayılan)
 *   node tools/map/fetch-overpass.mjs 1500       # 1500 m yarıçap
 *
 * Çıktı: data/osm/<id>-r<yarıçap>.json  (ham Overpass JSON, depoya girmez)
 *
 * NOT: Bu ortamda overpass-api.de erişilemez (yalnızca npm/pypi/GitHub API açık).
 * Bu yüzden araç **başarısız olursa sessizce boş veri üretmez**: hata verir,
 * çıkış kodu 1’dir ve hiçbir dosya yazılmaz. Ağ açıldığında aynı komut çalışır.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { SITE } from '../../src/data/site-context.js';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];

export function buildQuery(lat, lon, radius) {
  const around = `(around:${radius},${lat},${lon})`;
  return `[out:json][timeout:180];
(
  way["building"]${around};
  relation["building"]${around};
  way["highway"]${around};
  way["barrier"]${around};
  way["leisure"]${around};
  way["landuse"]${around};
  way["natural"]${around};
  way["sport"]${around};
  way["amenity"]${around};
  node["natural"="tree"]${around};
  node["highway"="crossing"]${around};
  node["amenity"]${around};
);
out body geom;`;
}

async function main() {
  const radius = Number(process.argv[2] || SITE.osm.queryAreaMeters);
  const { lat, lon } = SITE.origin;
  const query = buildQuery(lat, lon, radius);

  let lastError = null;
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(120000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const dir = resolve('data/osm');
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${SITE.id}-r${radius}.json`);
      writeFileSync(file, JSON.stringify(json));
      const count = json.elements?.length ?? 0;
      console.log(`yazıldı ${file} · ${count} OSM öğesi · kaynak ${endpoint}`);
      return;
    } catch (error) {
      lastError = error;
      console.warn(`atlandı ${endpoint}: ${error.message}`);
    }
  }
  console.error('\nOSM verisi indirilemedi (ağ kapalı olabilir).');
  console.error(`son hata: ${lastError?.message ?? 'bilinmiyor'}`);
  console.error('Veri gelmeden dış dünya üretilmez; bkz. docs/r29-dis-dunya-altyapisi.md');
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
