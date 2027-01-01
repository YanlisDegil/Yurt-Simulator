# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T19:28:46.292Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   26af6d324f6fc8769696445404e1261b47e4dda0
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/asset-pipeline.md
 M docs/known-gaps.md
 M docs/performance.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M docs/tur-raporu-r10.md
 M docs/visual-quality.md
 M index.html
 M scripts/smoke-test.mjs
 M src/app/main.js
 M src/config.js
 M src/render/scene.js
 M src/world/furniture.js
?? docs/onizleme/rt-r19-yol-izleyici.png
?? src/render/ao-bake.js
?? src/render/particles.js
?? src/render/raytracer.js
?? tests/unit/ao-bake.test.mjs
?? tests/unit/part-transform.test.mjs
?? tests/unit/particles.test.mjs
?? tests/unit/raytracer.test.mjs
?? tools/preview/render-rt.mjs
?? tools/preview/views-rt-r19.json
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r19 | 2026.12.31-r19 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r19 | yurt-2026-12-31-r19 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
