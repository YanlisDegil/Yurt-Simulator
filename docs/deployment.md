# Dağıtım

## 1. Akış

```
push (main / rebuild/**)  →  verify (smoke + unit + integration + build)
pull_request              →  verify
main + push               →  verify → deploy (dist/) → post-deploy asset check
```

`.github/workflows/pages.yml` iki iş (job) çalıştırır:

1. **verify**: `node scripts/smoke-test.mjs`, `npm run test:unit`, `npm run test:integration`,
   `npm run build`, ardından statik kontrollerin `dist/` üzerinde tekrarı.
2. **deploy** (yalnızca `main` + push): `dist/` yüklenir, GitHub Pages'e dağıtılır, ardından
   `index.html`, `styles.css`, `src/app/main.js`, `vendor/three/three.module.js`,
   `vendor/three/three.core.js` için HTTP 200 kontrolü yapılır.

Raporda hangi işlerin koştuğu ayrıca belirtilir; başarısız olan iş varsa PR birleştirilmez.

## 2. Neden `dist/`?

- Kaynak ağacındaki göreli import'lar `?v=` sorgusu taşımaz → Node testleri doğrudan çalışır.
- Yayın kopyasında HTML ana modülü, import map ve **tüm göreli import'lar** aynı
  `CACHE_TAG` etiketini taşır (`scripts/build-site.mjs`).
- `vendor/three/**` damgalanmaz: sürüm sabittir ve içerik olarak değişmez (MIT lisansı korunur).

`CACHE_TAG` tek kaynaktan gelir: `src/config.js`. Sürüm artırırken yalnızca orayı değiştirip
`npm run build` çalıştırmak yeterlidir.

## 3. Alt yol (project subpath)

Site `https://yanlisdegil.github.io/Yurt-Simulator/` altında yayınlanır. Bu nedenle:

- Tüm yollar **göreli** (`./src/...`, `./vendor/...`), kök `/` ile başlayan yol yok.
- Büyük/küçük harf duyarlılığı: dosya adları küçük harf, import'larla birebir aynı.
  (`smoke-test.mjs` her import'un diskte var olduğunu kontrol eder.)
- `.nojekyll` dosyası oluşturulur (alt çizgiyle başlayan dosyaların servis edilmesi için).

## 4. Yayın sonrası doğrulama (DEPLOY-003)

```bash
BASE=https://yanlisdegil.github.io/Yurt-Simulator/
for p in "" styles.css src/app/main.js vendor/three/three.module.js vendor/three/three.core.js; do
  echo "$p → $(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
```

Beklenen: hepsi `200`. `404` alırsanız önce dosya adı büyük/küçük harfini, sonra
`dist/` içinde dosyanın gerçekten olduğunu kontrol edin.

## 5. Önbellek

- GitHub Pages statik varlıkları kısa ömürlü önbellekle sunar; asıl koruma `?v=CACHE_TAG`.
- Servis çalışanı (service worker) yok → eski sürümün takılı kalması beklenmez.
- Sürüm etiketi tutarsızlığı `npm run smoke` ile yakalanır (`dist/` damga kontrolü).

## 6. Raporlama

Her yayında şunlar raporlanır: hangi işler koştu, test sayıları, yayın URL'si,
commit SHA'sı, varsa kalan boşluklar. "Her şey düzeldi" ifadesi kullanılmaz.
