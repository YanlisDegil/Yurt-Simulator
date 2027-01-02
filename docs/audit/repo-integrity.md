# Depo bütünlüğü denetimi (ALAN 02)

Üretim: 2027-01-02T06:35:19.999Z · betik: `scripts/repo-integrity.mjs`

## Git durumu

```
branch: arena/81c11245-yurt-simulator
head:   9f52b4b548d4d14450f1ecaa8aa84753cc5c9d65
main:   d5c76abf1fc81da3fa81d52e1cab4d85ce4b96ae
```

### git status --porcelain

```
M docs/audit/repo-integrity.md
 M docs/hikaye-tasarimi.md
 M docs/known-gaps.md
 M docs/repo-baseline.json
 M docs/roadmap.md
 M index.html
 M src/app/main.js
 M src/config.js
 M src/ui/hud.js
 M styles.css
?? src/data/quests.js
?? src/game/quests.js
?? src/game/state.js
?? src/game/trade.js
?? src/ui/journal.js
?? tests/integration/quest-flow.test.mjs
?? tests/unit/game-state.test.mjs
?? tests/unit/journal-ui.test.mjs
?? tests/unit/quest-system.test.mjs
?? tests/unit/trade.test.mjs
```

## Sürüm karşılaştırması

| Alan | Baseline | Kaynak | Durum |
|---|---|---|---|
| VERSION | 2026.12.31-r21 | 2026.12.31-r21 | ✔ |
| CACHE_TAG | yurt-2026-12-31-r21 | yurt-2026-12-31-r21 | ✔ |
| three REVISION | 188 | 188 | ✔ |
| package version | 2.0.0 | 2.0.0 | ✔ |

## Bulgular

- ✔ hata yok
- ⚠ izlenmeyen dosya var — commit öncesi gözden geçir
