# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T18:15:46.867Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   90c6bcdbb61cd5458cf110fd94ecb20a82e8fe0a
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/asset-licenses.md
 M docs/asset-pipeline.md
 M docs/audit-status.md
 M docs/audit/repo-integrity.md
 M docs/known-gaps.md
 M docs/performance.md
 M docs/render-lifecycle.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M docs/tur-raporu-r10.md
 M index.html
 M src/config.js
 M src/render/createRenderer.js
 M tools/preview/render-scene.mjs
?? docs/onizleme/hdri-r17-ortam.png
?? docs/onizleme/hdri-r17-sahne.png
?? public/models/hdri/
?? src/render/environment.js
?? tests/unit/environment.test.mjs
?? tools/assets/hdri-from-exr.mjs
?? tools/preview/env-map.mjs
?? tools/preview/render-env.mjs
?? tools/preview/views-hdri-r17.json
?? vendor/three/addons/libs/
?? vendor/three/addons/loaders/HDRLoader.js
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r17 | 2026.12.31-r17 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r17 | yurt-2026-12-31-r17 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
