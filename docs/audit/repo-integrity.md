# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T09:48:45.932Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   095347c41a37bb6e8083863438e11191f97234be
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/architecture-assumptions.md
 M docs/audit/repo-integrity.md
 M docs/evidence.md
 M docs/known-gaps.md
 M docs/onizleme/kat1-plan-r23.png
 M docs/r23-kat1-referans-plani.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M index.html
 M public/models/shell/shell-parts.json
 M scripts/smoke-test.mjs
 M src/config.js
 M src/data/building.js
 M src/data/npc-rota.js
 M src/data/room-seats.js
 M src/world/furniture-layout.js
 M src/world/furniture.js
 M src/world/npc-spec.js
 M src/world/plan-validation.js
 M tests/unit/ground-program.test.mjs
 M tests/unit/plan-integrity.test.mjs
 M tests/unit/upper-floor.test.mjs
 M tools/preview/render-plan-r23.mjs
?? docs/denetim-r25.md
?? tests/unit/r25-rules.test.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r25 | 2026.12.31-r25 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r25 | yurt-2026-12-31-r25 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
