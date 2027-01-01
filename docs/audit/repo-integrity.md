# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T18:27:35.442Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   419f9eec405546653514ea4e7930e2d22218467a
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/asset-pipeline.md
 M docs/audit/repo-integrity.md
 M docs/known-gaps.md
 M docs/performance.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M docs/tur-raporu-r10.md
 M docs/visual-quality.md
 M index.html
 M scripts/smoke-test.mjs
 M src/config.js
 M src/render/material-catalog.js
 M src/render/materials.js
 M tests/unit/materials.test.mjs
?? docs/onizleme/pbr-r18-haritalar.png
?? docs/onizleme/pbr-r18-malzemeler.png
?? src/render/surface-textures.js
?? tests/unit/surface-textures.test.mjs
?? tools/preview/render-materials.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r18 | 2026.12.31-r18 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r18 | yurt-2026-12-31-r18 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
