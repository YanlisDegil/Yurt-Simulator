# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T17:37:39.132Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   10d22ad95d3946989cc492301e0b23d3cd920dbd
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/npc-system.md
 M docs/repo-baseline.json
 M docs/tur-raporu-r10.md
 M index.html
 M src/config.js
 M src/render/npc-render.js
 M tests/integration/scene.test.mjs
?? docs/onizleme/npc-r15-yuruyus.png
?? src/world/ik.js
?? tests/unit/ik.test.mjs
?? tools/preview/
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r15 | 2026.12.31-r15 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r15 | yurt-2026-12-31-r15 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
