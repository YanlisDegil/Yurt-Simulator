# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T08:24:42.207Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   b4e58990d39f379027cfd04e1afb00a49c84c2ef
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M index.html
 M public/models/shell/shell-parts.json
 M scripts/smoke-test.mjs
 M src/config.js
 M src/data/building.js
 M src/data/npc-rota.js
 M src/data/quests.js
 M src/data/room-migration.js
 M src/data/room-seats.js
 M src/game/npc-system.js
 M src/world/furniture-layout.js
 M src/world/npc-spec.js
 M tests/integration/world.test.mjs
 M tests/unit/furniture-rules.test.mjs
 M tests/unit/npc-movement.test.mjs
 M tests/unit/npc-placement.test.mjs
 M tests/unit/npc-seating.test.mjs
 M tests/unit/npc-system.test.mjs
 M tests/unit/plan-integrity.test.mjs
 M tests/unit/quest-system.test.mjs
 M tests/unit/r20-rules.test.mjs
 M tests/unit/upper-floor.test.mjs
 M tools/data/build-room-seats.mjs
?? docs/onizleme/kat1-plan-r23.png
?? docs/r23-kat1-referans-plani.md
?? tools/preview/render-plan-r23.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r23 | 2026.12.31-r23 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r23 | yurt-2026-12-31-r23 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
