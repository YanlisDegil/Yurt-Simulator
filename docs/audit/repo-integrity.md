# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T09:15:20.287Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   7b4054108a86bbf82c3ae5313bbe1eaddfce827d
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/known-gaps.md
 M docs/onizleme/kat1-plan-r23.png
 M docs/repo-baseline.json
 M docs/roadmap.md
 M index.html
 M scripts/smoke-test.mjs
 M src/app/main.js
 M src/config.js
 M src/render/createRenderer.js
 M tools/preview/render-plan-r23.mjs
?? docs/onizleme/renk-r24-derecelendirme.png
?? docs/onizleme/renk-r24-kaynak.png
?? docs/r24-renk-derecelendirme.md
?? src/render/color-grade.js
?? tests/unit/color-grade.test.mjs
?? tools/preview/bitmap-font.mjs
?? tools/preview/render-grade-r24.mjs
?? tools/preview/views-grade-r24.json
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r24 | 2026.12.31-r24 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r24 | yurt-2026-12-31-r24 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
