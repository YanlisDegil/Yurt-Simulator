# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T07:46:25.966Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   8cc01d228761c73b717bfcdbe233983fa49a8680
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/r22-dagilim-ve-tezgah.md
 M scripts/smoke-test.mjs
 M src/world/npc-geometry.js
?? docs/onizleme/npc-r22-dagilim.png
?? tools/preview/render-npc-poses-r22.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r22 | 2026.12.31-r22 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r22 | yurt-2026-12-31-r22 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
