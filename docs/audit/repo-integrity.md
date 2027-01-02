# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T13:32:53.171Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   5642f222a362c9596bad9497c8042ef25db0b1c5
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/repo-baseline.json
 M index.html
 M scripts/smoke-test.mjs
 M src/config.js
 M tools/preview/render-site-plan.mjs
?? data/imagery/
?? docs/onizleme/mahalle-plani-r30.png
?? docs/onizleme/uydu-iz-dogrulama.png
?? docs/r30-uydu-goruntusunden-mahalle.md
?? tests/unit/imagery-extract.test.mjs
?? tools/map/extract-imagery.mjs
?? tools/preview/render-imagery-overlay.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r30 | 2026.12.31-r30 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r30 | yurt-2026-12-31-r30 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
