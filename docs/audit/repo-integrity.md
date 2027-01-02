# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T12:04:06.777Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   b5c2e584a5c7a301ac1d863b1e2f5284e5198e02
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/denetim-r25.md
 M docs/evidence.md
 M docs/known-gaps.md
 M docs/onizleme/kat1-plan-r23.png
 M docs/repo-baseline.json
 M docs/roadmap.md
 M index.html
 M public/models/shell/shell-parts.json
 M scripts/smoke-test.mjs
 M src/config.js
 M src/data/building.js
?? docs/onizleme/koridor-ucu-r26.png
?? docs/r26-koridor-ucu-kapisi.md
?? tests/integration/corridor-end-door.test.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r26 | 2026.12.31-r26 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r26 | yurt-2026-12-31-r26 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
