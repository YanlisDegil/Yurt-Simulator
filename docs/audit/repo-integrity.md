# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T17:26:51.582Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   b568094185b60dbb187b5d37c3599941e78ba008
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/npc-system.md
 M docs/repo-baseline.json
 M docs/tur-raporu-r10.md
 M index.html
 M public/models/npc/kemal.glb
 M public/models/npc/sefa.glb
 M public/models/npc/semih.glb
 M src/config.js
 M src/render/materials.js
 M src/render/npc-render.js
 M src/world/kit-geometry.js
 M src/world/npc-geometry.js
 M tests/unit/npc-glb.test.mjs
 M tools/assets/build-npc.mjs
 M tools/assets/validate-npc.mjs
?? docs/onizleme/npc-r14-govde.png
?? docs/onizleme/npc-r14-heykel-kafa.png
?? docs/onizleme/npc-r14-yuz.png
?? src/world/npc-sculpt.js
?? tests/unit/npc-sculpt.test.mjs
?? tools/assets/png.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r14 | 2026.12.31-r14 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r14 | yurt-2026-12-31-r14 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
