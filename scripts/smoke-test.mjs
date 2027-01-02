#!/usr/bin/env node
/**
 * STATİK KONTROL — tarayıcı açmadan yapılabilecek doğrulamalar (DEPLOY-001/002).
 *
 * Kapsam:
 *  - Gerekli dosyalar (index.html, stiller, modüller, satıcı three sürümü).
 *  - Import map: CDN yok, yerel vendor yolu doğru.
 *  - Tüm göreli import'lar diskte var olan dosyalara çözülüyor.
 *  - CACHE_TAG tutarlılığı (index.html + dist/ varsa tüm import'lar).
 *  - HTML/CSS sözleşmeleri: dokunmatik katmanlar, zoom kilidi yok, harita düğmeleri.
 *  - Eski dosyalar (legacy.html, denetim/) korunuyor mu?
 */

import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const root = resolve('.');
let pass = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    pass += 1;
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function read(path) {
  return readFileSync(join(root, path), 'utf8');
}

function walk(directory, filter) {
  const out = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...walk(full, filter));
    else if (filter(full)) out.push(full);
  }
  return out;
}

// ---- Dosya varlığı ----
const REQUIRED = [
  'index.html',
  'styles.css',
  'legacy.html',
  'src/config.js',
  'src/app/main.js',
  'src/world/plan.js',
  'src/world/architecture.js',
  'src/world/furniture.js',
  'src/world/furniture-layout.js',
  'src/world/assemble.js',
  'src/world/locate.js',
  'src/physics/collision.js',
  'src/interaction/doors.js',
  'src/interaction/door-geometry.js',
  'src/controls/input.js',
  'src/game/player.js',
  'src/render/createRenderer.js',
  'src/render/materials.js',
  'src/render/scene.js',
  'src/render/instancing.js',
  'src/render/variation.js',
  'src/render/palette.js',
  'src/render/kit-instancing.js',
  'src/world/kit.js',
  'src/world/kit-geometry.js',
  'tools/assets/build-kit.mjs',
  'tools/assets/validate-kit.mjs',
  'tools/assets/export-kit-parts.mjs',
  'tools/blender/build_kit.py',
  'tools/blender/validate.py',
  'public/models/kit/kit-parts.json',
  'public/models/kit/chair.glb',
  'public/models/kit/waterDispenser.glb',
  'src/game/clock.js',
  'src/world/npc-spec.js',
  'src/world/npc-geometry.js',
  'src/game/npc-system.js',
  'src/render/npc-render.js',
  'src/ui/dialogue.js',
  'tools/assets/export-shell.mjs',
  'tools/blender/build_shell.py',
  'tools/blender/validate_shell.py',
  'public/models/shell/shell-parts.json',
  'tools/assets/build-npc.mjs',
  'tools/assets/validate-npc.mjs',
  'public/models/npc/sefa.glb',
  'public/models/npc/semih.glb',
  'public/models/npc/kemal.glb',
  'src/render/lifecycle.js',
  'src/game/quality-controller.js',
  'src/game/settings.js',
  'src/platform/orientation.js',
  'public/manifest.webmanifest',
  'src/ui/hud.js',
  'src/ui/map.js',
  'vendor/three/three.module.js',
  'vendor/three/three.core.js',
  'vendor/three/addons/loaders/GLTFLoader.js',
  'vendor/three/addons/utils/BufferGeometryUtils.js',
  'vendor/three/addons/loaders/HDRLoader.js',
  'vendor/three/addons/environments/RoomEnvironment.js',
  'src/render/environment.js',
  'src/render/surface-textures.js',
  'src/render/material-catalog.js',
  'src/render/raytracer.js',
  'src/render/ao-bake.js',
  'src/render/particles.js',
  'tools/preview/render-rt.mjs',
  'tools/preview/views-rt-r19.json',
  'docs/onizleme/rt-r19-yol-izleyici.png',
  'docs/onizleme/npc-r22-dagilim.png',
  'tools/preview/render-npc-poses-r22.mjs',
  'docs/onizleme/kat1-plan-r23.png',
  'tools/preview/render-plan-r23.mjs',
  'docs/r23-kat1-referans-plani.md',
  'src/render/color-grade.js',
  'docs/onizleme/renk-r24-derecelendirme.png',
  'docs/onizleme/renk-r24-kaynak.png',
  'tools/preview/render-grade-r24.mjs',
  'tools/preview/views-grade-r24.json',
  'tools/preview/bitmap-font.mjs',
  'docs/r24-renk-derecelendirme.md',
  'docs/denetim-r25.md',
  'tests/unit/r25-rules.test.mjs',
  'docs/r26-koridor-ucu-kapisi.md',
  'docs/onizleme/koridor-ucu-r26.png',
  'docs/r27-referans-plan-kat1.md',
  'docs/r29-dis-dunya-altyapisi.md',
  'docs/onizleme/site-plani-veri-yok.png',
  'docs/onizleme/site-plani-ornek.png',
  'src/data/geo.js',
  'src/data/site-context.js',
  'src/data/site.generated.js',
  'src/world/exterior/geometry.js',
  'src/world/exterior/index.js',
  'tools/map/fetch-overpass.mjs',
  'tools/map/ingest-osm.mjs',
  'tools/map/extract-imagery.mjs',
  'tools/preview/render-imagery-overlay.mjs',
  'data/imagery/neighborhood.site.json',
  'docs/onizleme/uydu-iz-dogrulama.png',
  'docs/onizleme/mahalle-plani-r30.png',
  'docs/r30-uydu-goruntusunden-mahalle.md',
  'tests/unit/imagery-extract.test.mjs',
  'src/data/campus.js',
  'tools/preview/render-blockout.mjs',
  'tests/unit/campus-data.test.mjs',
  'docs/r31-kampus-ve-mahalle-verisi.md',
  'docs/onizleme/r31-karsilastirma.png',
  'docs/onizleme/r31-mahalle-ustten.png',
  'docs/onizleme/r31-mahalle-kusbakisi.png',
  'docs/onizleme/r31-sokak-yakin.png',
  'tests/unit/geo.test.mjs',
  'tests/unit/osm-ingest.test.mjs',
  'tests/unit/exterior-world.test.mjs',
  'docs/onizleme/koridor-ucu-r27.png',
  'docs/onizleme/tuvalet-holu-r27.png',
  'tests/integration/corridor-end-door.test.mjs',
  'public/models/hdri/sky.hdr',
  'vendor/three/LICENSE',
  'denetim/index.html',
  'public/models/ASSET-LICENSE.txt'
];
for (const file of REQUIRED) {
  check(`dosya var: ${file}`, existsSync(join(root, file)));
}

// ---- index.html sözleşmeleri ----
const html = read('index.html');
check('import map yerel three kullanıyor', /"three"\s*:\s*"\.\/vendor\/three\/three\.module\.js/.test(html));
check('CDN bağlantısı yok', !/jsdelivr|unpkg|cdn\./i.test(html));
check('modül girişi main.js', /<script type="module" src="\.\/src\/app\/main\.js/.test(html));
check('viewport zoom kilidi yok (MOB-005)', !/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(html));
check('canvas sahnesi var', /<canvas id="scene"/.test(html));
check('HUD kat/oda alanları var', /id="hud-floor"/.test(html) && /id="hud-room"/.test(html));
check('joystick katmanı var', /id="joystick"/.test(html) && /id="joystick-knob"/.test(html));
check('etkileşim düğmesi var', /data-action="interact"/.test(html));
check('harita katmanı var', /id="map-overlay"/.test(html) && /id="map-canvas"/.test(html));
check('harita kat düğmeleri dört kat', ['basement', 'ground', 'level-1', 'level-2'].every((id) => html.includes(`data-floor="${id}"`)));
check('başlangıç menüsü ve başla düğmesi', /id="menu"/.test(html) && /id="start-button"/.test(html));
check('yükleme katmanı var', /id="loading"/.test(html));
check('yön kapısı var (kart 209/219)', /id="rotate-gate"/.test(html) && /id="rotate-button"/.test(html));
check('hatada yeniden dene düğmeleri var', /id="retry-button"/.test(html) && /id="safe-button"/.test(html));
check('ayarlar paneli var (hassasiyet/FOV/invert)', /id="set-mouse"/.test(html) && /id="set-touch"/.test(html) && /id="set-fov"/.test(html) && /id="set-invert"/.test(html));
check('instancing kat+sektör anahtarı kullanıyor (YS-05-11)', /groupPartsIntoBuckets/.test(read('src/render/scene.js')) && /sectorForZ/.test(read('src/render/instancing.js')));
check('gölge haritası dondurulmuş (YS-05-12)', /shadowMap\.autoUpdate\s*=\s*false/.test(read('src/render/createRenderer.js')) && /requestShadowUpdate/.test(read('src/render/createRenderer.js')));
check('kalite profillerinde instancing bütçesi var', ['low', 'medium', 'high'].every((id) => new RegExp(`id: '${id}'`).test(read('src/config.js'))) && (read('src/config.js').match(/instancingBudget:/g) || []).length >= 3);
check('kit nesneleri sahnede instancing ile çiziliyor', /groupKitPlacements/.test(read('src/render/scene.js')) && /buildKitGeometry/.test(read('src/render/scene.js')));
check('kit materyal grupları kayıtlı', ['kitSolid', 'kitMetal', 'kitGlass', 'kitEmissive'].every((k) => read('src/render/material-keys.js').includes(k)) && ['kitSolid', 'kitMetal', 'kitGlass', 'kitEmissive'].every((k) => read('src/render/materials.js').includes(k)));
check('palet tek kaynak (materials.js ile aynı tonlar)', ['0xe9e2d4', '0x9a6b43', '0xc1663f', '0x5b7285'].every((hex) => read('src/render/materials.js').includes(hex) && read('src/render/palette.js').includes(hex)));
check('montaj kit hattını kullanıyor', /hasKitModel/.test(read('src/world/assemble.js')) && /kitPlacements/.test(read('src/world/assemble.js')));
check('kit GLB hattı paket betiklerine bağlı', /assets:build/.test(read('package.json')) && /assets:validate/.test(read('package.json')));
check('prosedürel örnekleme bağlı (renk/ölçek sapması)', /setColorAt/.test(read('src/render/scene.js')) && /tintFor/.test(read('src/render/scene.js')) && /hash01/.test(read('src/render/variation.js')));
check('duvar eşyaları montaj yüksekliğiyle asılıyor', /MOUNT_LIFT/.test(read('src/world/furniture.js')) && /mountLiftFor/.test(read('src/world/assemble.js')));
check(
  'Tur B mobilyaları yerleşimde kullanılıyor',
  ['deskLamp', 'wallClock', 'waterDispenser', 'studyTable'].every((t) =>
    read('src/world/furniture-layout.js').includes(`'${t}'`)
  )
);
// KULLANICI KURALI (görev 4/13): öğrenci odalarında pano/raf/kilim/perde/dekor
// bulunmaz. Bu yasak kod düzeyinde de doğrulanır.
check(
  'öğrenci odası döşemesinde dekor yok',
  (() => {
    const source = read('src/world/furniture-layout.js');
    const start = source.indexOf('function layoutStudentRoom');
    const end = source.indexOf('function layoutPlayerRoom');
    const body = source.slice(start, end);
    return !['poster', 'wallShelf', 'shelf', 'rug', 'curtain', 'slippers'].some((t) => body.includes(`'${t}'`));
  })()
);
check('yemekhane ev tipi masa üretiyor', /fabric/.test(read('src/world/furniture.js')) && /örtü|tablecloth|masa örtüsü/i.test(read('src/world/furniture.js')));
check('duvar aksan renkleri kayıtlı', /wallAccent/.test(read('src/render/material-keys.js')) && /wallAccent/.test(read('src/render/materials.js')));
check('manifest bağlı ve yatay yönlü', /rel="manifest"/.test(html) && /"orientation"\s*:\s*"landscape"/.test(read('public/manifest.webmanifest')));
const codeLinesWithForceLoss = walk(join(root, 'src'), (f) => f.endsWith('.js')).flatMap((file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && line.includes('forceContextLoss('))
);
check('rutin kalite yolunda forceContextLoss çağrısı yok (YS-05-01)', codeLinesWithForceLoss.length === 0, `${codeLinesWithForceLoss.length} çağrı`);
check('tek renderer sözleşmesi belgeli', /Tek'tir|tek renderer|TEK'tir/i.test(read('src/app/main.js')) || /forceContextLoss\(\) yok/i.test(read('src/render/createRenderer.js')));

// ---- Tur D: NPC + diyalog + saat sözleşmeleri ----
check('saat HUD alanları var', /id="hud-clock-time"/.test(html) && /id="hud-clock-phase"/.test(html));
check('diyalog paneli işaretlemesi var', /<section id="dialogue"/.test(html) && /data-dialogue-text/.test(html) && /data-dialogue-choices/.test(html));
check('diyalog paneli erişilebilir (aria-live, gerçek düğmeler)', /aria-live="polite"/.test(html) && /data-dialogue-close/.test(html));
check('main.js NPC sistemini kuruyor', /createNpcSystem/.test(read('src/app/main.js')) && /createNpcVisuals/.test(read('src/app/main.js')));
check('main.js diyalog ve saati bağlıyor', /createDialogueUi/.test(read('src/app/main.js')) && /setClock/.test(read('src/app/main.js')) && /createGameClock/.test(read('src/app/main.js')));
check('saat varsayılan 18:40', /18 \* 60 \+ 40|1140/.test(read('src/app/main.js')));
check('program pencereleri: etüt/teneffüs/ikinci etüt', ['study-1', 'break', 'study-2'].every((id) => read('src/game/clock.js').includes(`'${id}'`)));
check('üç NPC tanımlı (Sefa/Semih/Kemal)', ['sefa', 'semih', 'kemal'].every((id) => read('src/world/npc-spec.js').includes(`id: '${id}'`)));
check('blendshape listesi 24 hedef', (read('src/world/npc-geometry.js').match(/^\s+'[a-zA-Z]+',?$/gm) || []).length >= 24 || /HEAD_MORPH_NAMES\s*=/.test(read('src/world/npc-geometry.js')));
check('NPC GLB yazıcı + doğrulayıcı var', /parseGlb/.test(read('tools/assets/build-npc.mjs')) && /validateNpcs/.test(read('tools/assets/validate-npc.mjs')));

// ---- Görsel kalite sözleşmeleri (z-fighting / merdiven / ışık) ----
const architecture = read('src/world/architecture.js');
check('yüzey ayırma ofseti tanımlı (z-fighting önlemi)', /SURFACE_EPS/.test(architecture) && /TERRAIN_TOP/.test(architecture));
// Giriş basamakları avluya iner: dış zemin, zemin kat kotunun (0) altındadır.
check('dış zemin bina kotunun altında', /TERRAIN_TOP = -0\.\d+/.test(architecture) && /buildEntry\(plan\)/.test(architecture));
check('merdiven basamakları ahşap kaplama + rıht kullanıyor', /stairTread/.test(architecture) && /stairRiser/.test(architecture));
check('merdiven malzemeleri palet + kayıtta', ['stairTread', 'stairRiser'].every((key) => read('src/render/palette.js').includes(key)) && ['stairTread', 'stairRiser'].every((key) => read('src/render/materials.js').includes(key)));
check('süpürgelik üreticisi var', /function buildSkirting/.test(architecture) && /buildSkirting\(plan\)/.test(architecture));
check('kamera yakın düzlemi derinlik hassasiyeti için 0.1', /near: 0\.1/.test(read('src/config.js')));
check('gölge bias/normalBias ayarlı ve dolgu ışığı var', /normalBias/.test(read('src/render/scene.js')) && /DirectionalLight\(0xc6dcff/.test(read('src/render/scene.js')));
check('ACES pozlama ayarlı', /toneMappingExposure = 1\.06/.test(read('src/render/createRenderer.js')));
check('z-fighting ve süpürgelik testleri var', existsSync('tests/unit/zfight.test.mjs') && existsSync('tests/unit/skirting.test.mjs'));
check('Blender kabuk köprüsü: belge + betik', existsSync('public/models/shell/shell-parts.json') && existsSync('tools/blender/build_shell.py'));

// ---- CACHE_TAG tutarlılığı ----
const tagMatch = read('src/config.js').match(/CACHE_TAG\s*=\s*'([^']+)'/);
check('CACHE_TAG tanımlı', !!tagMatch);
if (tagMatch) {
  const tag = tagMatch[1];
  check('ana modül sorgusu CACHE_TAG ile', html.includes(`./src/app/main.js?v=${tag}`));
  check('stil sorgusu CACHE_TAG ile', html.includes(`./styles.css?v=${tag}`));
  check('import map sorgusu CACHE_TAG ile', html.includes(`three.module.js?v=${tag}`));
}

// ---- Göreli import çözümlemesi ----
const sources = walk(join(root, 'src'), (file) => file.endsWith('.js'));
const importPattern = /(?:from|import)\s*['"](\.[^'"]+)['"]/g;
let importCount = 0;
for (const file of sources) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(importPattern)) {
    importCount += 1;
    const specifier = match[1].split('?')[0];
    const target = resolve(dirname(file), specifier);
    check(`import çözülüyor: ${specifier} ← ${file.replace(root + '/', '')}`, existsSync(target));
  }
}
check('modül grafiği yeterince büyük', importCount > 20, `${importCount} import`);

// ---- dist/ derlemesi (varsa) ----
if (existsSync(join(root, 'dist/index.html')) && tagMatch) {
  const tag = tagMatch[1];
  const distHtml = read('dist/index.html');
  check('dist ana modül damgalı', distHtml.includes(`?v=${tag}`));
  let stamped = 0;
  let unstamped = 0;
  for (const file of walk(join(root, 'dist/src'), (entry) => entry.endsWith('.js'))) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(importPattern)) {
      if (match[1].includes(`?v=${tag}`)) stamped += 1;
      else unstamped += 1;
    }
  }
  check('dist tüm göreli import\'lar damgalı', unstamped === 0, `${stamped} damgalı, ${unstamped} damgasız`);
} else {
  console.log('not: dist/ bulunmadı — yayın derlemesi kontrolü atlandı (npm run build).');
}

// ---- CSS sözleşmeleri ----
const css = read('styles.css');
check('oyun yüzeyinde touch-action: none', /#scene\s*{[^}]*touch-action:\s*none/s.test(css));
check('düğmeler pointer-events: auto', /\.touch-button\s*{[^}]*pointer-events:\s*auto/s.test(css));
check('güvenli alan (safe-area) kullanılıyor', css.includes('safe-area-inset-bottom'));
check('yatay/dikey duyarlı kurallar', /orientation:\s*landscape/.test(css));
check('diyalog kartı stilize ve dokunulabilir', /\.dialogue-card\s*{[^}]*pointer-events:\s*auto/s.test(css) && /\.dialogue-choice\s*{/s.test(css));
check('saat HUD stili var', /#hud-clock\s*{/s.test(css) && /#hud-clock-phase\.is-study/s.test(css));

// ---- Eski varlıklar korunuyor ----
check('legacy.html korunuyor', existsSync(join(root, 'legacy.html')));
check('denetim sayfası korunuyor', existsSync(join(root, 'denetim/index.html')));
const modelsDir = join(root, 'public/models');
const glbs = existsSync(modelsDir) ? readdirSync(modelsDir).filter((f) => f.endsWith('.glb')) : [];
check('GLB varlıkları yerinde', glbs.length >= 5, `${glbs.length} dosya`);
const npcDir = join(root, 'public/models/npc');
const npcFiles = existsSync(npcDir) ? readdirSync(npcDir).filter((f) => f.endsWith('.glb')) : [];
// r20: oda yerleşimine göre 16 karakter (3 mevcut + 13 yeni).
check('NPC GLB on altı karakter', npcFiles.length === 16, `${npcFiles.length} dosya`);
check('NPC GLB boyutu makul', npcFiles.every((file) => statSync(join(npcDir, file)).size < 600 * 1024));

// ---- Sonuç ----
console.log(`\nStatik kontrol: ${pass} geçti, ${failures.length} başarısız`);
for (const failure of failures) console.log(`  ✗ ${failure}`);
if (failures.length) process.exit(1);
console.log('Tüm statik kontroller geçti.');
