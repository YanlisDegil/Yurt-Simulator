# Veri modeli ve ölçüm şeması

## 1. Koordinat ve birim sözleşmesi

- **1 birim = 1 metre.** Kodda ve belgelerde aynı kabul geçerlidir (`UNIT = 'meter'`).
- Y ekseni yukarı; +X doğu, +Z güney. Bina kuzeyi −Z'dir.
- Kat kotları Y üzerinden yönetilir: bodrum −3.2, zemin 0, 1. kat 3.2, 2. kat 6.4.
- Açılar radyan; `rotY` saat yönünün tersine (sağ el kuralı) döner.

## 2. Bina verisi (`src/data/building.js`)

```
BUILDING_DATA = {
  meta:   { id, name, version, provisional },
  site:   { xMin, xMax, zMin, zMax, corridorHalfWidth, ... },
  wells:  { main: {x1,z1,x2,z2}, basement: {...} },
  floors: [Floor],
  stairs: [Stair]
}
```

### Floor

| Alan | Tip | Açıklama |
|---|---|---|
| `id` | string | Dilden bağımsız kimlik (`ground`, `level-1`, …) |
| `label` | string | Türkçe etiket (`Giriş Katı`, `1. Kat`, …) |
| `elevation` | number | Kat kotu (m) |
| `height` | number | Kat yüksekliği (m) |
| `cells` | Cell[] | Dikdörtgen hücreler (oda/koridor/hol/boşluk) |
| `rooms` | Room[] | Hücrelerin mantıksal grupları |
| `doors` | Door[] | Komşu hücreler arası kapı/açıklık |
| `windows` | Window[] | Cephe pencereleri |
| `holes` | {rect}[] | Döşemedeki boşluklar (merdiven kuyusu) |

### Cell

`{ id, kind, rect: {minX, minZ, maxX, maxZ}, roomId?, sealed? }`
`kind`: `corridor | hall | room | wet | stair | shaft | sealed`

### Room

`{ id, floorId, name, kind, detail, provisional, rects[], bounds }`
Oda kimliği dilden bağımsızdır; `name` Türkçedir ve HUD/haritada görünür.

### Door

`{ id, type: 'single'|'double'|'passage', a, b, at, width, height, label, swing?, exterior? }`
`swing: 'a'` → kanat `a` hücresine açılır. Planda `Door` şunlara genişler:

`{ id, floorId, wallDir, line, wallThickness, openingStart, openingEnd, center, swingNormal, leaves[] }`
Her kanat: `{ hinge: {x,z}, dir: {x,z}, width }` — **görsel ve çarpışma bu iki alandan türetilir.**

### Window

`{ id, cellId, side, at, width, height, sill }` → planda
`{ start, end, line, normal, center }`.

### Stair

`{ id, well, lowerFloor, upperFloor, upperWellCell, label, provisional }` → planda
`{ inner, totalRise, stepCount, halfSteps, riser, tread, runLength, flightWidth,
   eastFlight, westFlight, parapet, steps[], landing, strip }`

- `steps[i] = { flight: 'east'|'west', index, topY, rect }`
- `landing = { topY, rect }`, `strip = { topY, rect }`
- Üst basamağın kotu **tam olarak** üst kat kotuna eşittir (test: `plan.test.mjs`).

## 3. Üretilen dünya (`src/world/assemble.js`)

```
World = {
  parts:     Part[],       // görsel
  colliders: Box[],        // mimari + mobilya
  walkables: Surface[],    // yürüme yüzeyi
  lights:    Light[],
  signs:     Sign[],
  plan, architecture, layout, stats
}
```

`Part = { kind:'box'|'cyl', mat, c:[x,y,z], s:[w,h,d] | r,h, rot?, yaw?, shadow }`

`Box = { minX, maxX, minY, maxY, minZ, maxZ, tag }`
`Surface = { minX, maxX, minZ, maxZ, y, tag }`

`tag` öneki türü belirtir: `wall:`, `slab:`, `stair:`, `guard:`, `furniture:`, `door:`.

## 4. Mobilya şeması

```
FurnitureItem = {
  id, type, floorId, roomId,
  x, z,            // merkez (dünya)
  w, d, h,         // metre
  rotY,            // radyan
  solid?,          // çarpışma var mı (varsayılan true)
  mount?,          // duvara monte (çarpışma yok)
  opts?,           // türe özel seçenekler
  allowOverlap?    // örn. klozet + kabin
}
```

Yerleşim doğrulaması (`furniture-layout.js`) şu hataları üretir:
`FURNITURE_OUTSIDE_ROOM`, `FURNITURE_IN_DOOR_SWING`, `FURNITURE_OVERLAP`.
Bu sürümde üretilen yerleşimde **0 uyarı** vardır (test ile sabitlenmiştir).

## 5. Ölçüm şeması

Bir ölçüm kaydı şu alanları taşımalıdır (yerinde doğrulama için):

| Alan | Örnek |
|---|---|
| `subjectId` | `corridor-g-ground` |
| `quantity` | `clearWidth` |
| `value` / `unit` | `2.30` / `m` |
| `method` | `laser` \| `tape` \| `plan` \| `photo-estimate` |
| `uncertainty` | `±0.02 m` |
| `measuredBy` / `measuredAt` | isim / tarih |
| `sourceRef` | plan dosyası veya fotoğraf kimliği |
| `confidence` | `verified` \| `provisional` |

Bu şema henüz bir dosyada tutulmuyor; `docs/architecture-assumptions.md` tablosu
geçici kayıt olarak kullanılıyor (bkz. `docs/known-gaps.md` TD-07).
