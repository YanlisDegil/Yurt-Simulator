# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-01T16:48:07.564Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   4e46579128fba167d738608090a1e41c534d5627
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/repo-baseline.json
 M index.html
 M public/models/kit/kit-parts.json
 M public/models/shell/shell-parts.json
 M src/config.js
 M src/data/building.js
 M src/render/npc-render.js
 M src/world/furniture-layout.js
 M src/world/furniture.js
 M src/world/kit.js
 M tests/integration/world.test.mjs
 M tests/unit/ground-floor.test.mjs
 M tests/unit/ground-program.test.mjs
 M tests/unit/kit.test.mjs
 M tests/unit/upper-floor.test.mjs
 M tools/assets/build-kit.mjs
?? public/models/kit/dryingRack.glb
?? public/models/kit/washer.glb
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.30-r11 | 2026.12.30-r11 | ✔ |
| CACHE_TAG | yurt-2026-12-30-r11 | yurt-2026-12-30-r11 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
