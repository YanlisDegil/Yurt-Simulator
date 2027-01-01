# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T18:02:44.278Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   aa0bdf99525259f8f7b7ce850d46b44c1fea26d9
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/asset-licenses.md
 M docs/asset-pipeline.md
 M docs/audit-status.md
 M docs/audit/repo-integrity.md
 M docs/known-gaps.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M docs/tur-raporu-r10.md
 M index.html
 M src/app/main.js
 M src/config.js
 M src/interaction/doors.js
 M src/render/scene.js
 M src/world/architecture.js
 M tests/integration/scene.test.mjs
?? docs/onizleme/varlik-r16-degisim.png
?? src/render/assets.js
?? tests/unit/assets.test.mjs
?? tools/preview/render-scene.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r16 | 2026.12.31-r16 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r16 | yurt-2026-12-31-r16 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
