# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T13:18:20.772Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   94482cbd8692b0cd15c9b8a0546fabf143888594
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M .gitignore
 M docs/repo-baseline.json
 M index.html
 M scripts/smoke-test.mjs
 M src/config.js
?? data/
?? docs/onizleme/site-plani-ornek.png
?? docs/onizleme/site-plani-veri-yok.png
?? docs/r29-dis-dunya-altyapisi.md
?? src/data/geo.js
?? src/data/site-context.js
?? src/data/site.generated.js
?? src/world/exterior/
?? tests/unit/exterior-world.test.mjs
?? tests/unit/geo.test.mjs
?? tests/unit/osm-ingest.test.mjs
?? tools/map/
?? tools/preview/render-site-plan.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r29 | 2026.12.31-r29 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r29 | yurt-2026-12-31-r29 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
