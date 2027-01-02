# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T13:41:13.376Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   399276c72cef05e16f1651721bd58091f7ddf734
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/repo-baseline.json
 M index.html
 M scripts/smoke-test.mjs
 M src/config.js
 M src/data/site-context.js
 M tools/map/extract-imagery.mjs
?? docs/onizleme/r31-karsilastirma.png
?? docs/onizleme/r31-mahalle-kusbakisi.png
?? docs/onizleme/r31-mahalle-ustten.png
?? docs/onizleme/r31-sokak-yakin.png
?? docs/r31-kampus-ve-mahalle-verisi.md
?? src/data/campus.js
?? tests/unit/campus-data.test.mjs
?? tools/preview/render-blockout.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r31 | 2026.12.31-r31 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r31 | yurt-2026-12-31-r31 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
