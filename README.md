# 🎬 CineRate

İzlediğin, izlemekte olduğun ve izlemek istediğin film ve dizileri tek yerde takip edebileceğin, tarayıcıda çalışan bir koleksiyon uygulaması. Sunucu ya da framework gerektirmez; tüm veriler tarayıcındaki IndexedDB'de saklanır.

[![Testler](https://github.com/UtkuCal/CineRate/actions/workflows/test.yml/badge.svg)](https://github.com/UtkuCal/CineRate/actions/workflows/test.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue.svg)](LICENSE)

**[Canlı demo →](https://utkucal.github.io/CineRate/)** (TMDB araması için kendi ücretsiz API anahtarını Ayarlar'dan girmen yeterli)

<p align="center">
  <img src="docs/screenshots/collection.jpg" alt="Koleksiyon ekranı" width="100%">
</p>

| Detay penceresi | İstatistikler | Mobil (açık tema) |
|---|---|---|
| <img src="docs/screenshots/detail.jpg" alt="Detay penceresi"> | <img src="docs/screenshots/stats.jpg" alt="İstatistikler"> | <img src="docs/screenshots/mobile.jpg" alt="Mobil görünüm, bölüm takibi" width="220"> |

<sub>Görüntüler `npm run screenshots` ile test verisinden otomatik üretilir; afişler telif içermeyen yer tutuculardır.</sub>

## Özellikler

- **TMDB entegrasyonu:** İsimle ara, çıkan sonuçlar arasından doğru yapımı seç; afiş, yönetmen, süre, tür ve puan otomatik dolar.
- **İzleme durumu:** Her içerik *İzledim*, *İzliyorum* ya da *İzleyeceğim* olarak işaretlenir.
- **Bölüm takibi:** Dizilerde kaldığın sezon ve bölüm tutulur. "+1 Bölüm" ile ilerlersin; son bölümde dizi otomatik olarak "İzledim"e geçer.
- **Zengin detay sayfası:** Özet, oyuncular, fragman, Türkiye'de hangi platformda izlenebileceği (JustWatch verisi) ve benzer yapımlar.
- **Keşfet:** Favorilerine ve 7+ puan verdiğin yapımlara göre kişisel öneriler.
- **Özel listeler:** Sürükle-bırak ile sıralanabilen listeler. Listeler koleksiyondaki içeriğe bağlıdır, yani düzenleme ve silme işlemleri listelere de yansır.
- **İstatistikler:** Toplam izleme süresi, ortalama puan, tür ve puan dağılımı, yıllara göre izleme.
- **Uygulama olarak kurulum (PWA):** Telefona veya bilgisayara uygulama gibi yüklenir; internet yokken de açılır, koleksiyon ve daha önce görülen afişler görünür.
- **Diğer:** Çoklu profil, koyu/açık tema, JSON yedekleme ve geri yükleme, klavye ile tam kullanım.

## Çalıştırma

Uygulama ES modülleri kullandığı için `index.html` dosyasına çift tıklayarak (`file://`) açılmaz; basit bir yerel sunucu gerekir:

```bash
git clone https://github.com/UtkuCal/CineRate.git
cd CineRate
npm start                    # Node ile → http://localhost:8000
# ya da: python3 -m http.server 8000
# ya da: VS Code "Live Server" eklentisi (proje 5501 portunda açılır; .vscode/settings.json)
```

### Uygulama olarak yükleme

Site açıkken Ayarlar (⚙️) → *Uygulamayı Yükle*'ye bas ya da tarayıcının adres çubuğundaki yükle simgesini kullan. Telefonda: Chrome'da menü → *Ana ekrana ekle*, iPhone'da Safari → Paylaş → *Ana Ekrana Ekle*. Kurulum için sitenin HTTPS üzerinden (ör. GitHub Pages) ya da `localhost`'tan açılmış olması gerekir.

### TMDB API anahtarı

[themoviedb.org](https://www.themoviedb.org/settings/api) üzerinden ücretsiz bir API anahtarı (v3) al ve iki yoldan biriyle tanımla:

- **Uygulama içinden:** Ayarlar (⚙️) → *TMDB API Anahtarı*. Anahtar yalnızca o tarayıcıda saklanır.
- **Dosyayla (yalnızca kendi bilgisayarında):** `config.example.js` dosyasını `config.js` adıyla kopyala ve anahtarını yaz. `config.js` git'e eklenmez; yayındaki sitede hiç istenmez.

## Proje yapısı

```
index.html            Sayfa iskeleti (inline JS yok; etkileşimler data-action öznitelikleriyle)
styles.css            Tüm stiller, koyu/açık tema
manifest.webmanifest  PWA bilgileri (ad, simgeler, renkler)
sw.js                 Service worker: çevrimdışı çalışma ve afiş önbelleği
icons/                Uygulama simgeleri
js/
  main.js             Giriş noktası: başlatma + tek merkezden olay yönlendirme
  constants.js        Sabitler (tür eşlemesi, depolama anahtarları…)
  logic.js            Saf iş mantığı: filtre/sıralama, bölüm ilerlemesi, istatistik, öneri, migrasyon
  utils.js            Kaçış (XSS), metin/tarih yardımcıları
  tmdb.js             TMDB API istekleri ve yanıt dönüştürme
  pwa.js              Service worker kaydı ve "Uygulamayı Yükle" butonu
  db.js · store.js    IndexedDB ve veri kaydetme/yükleme
  state.js · events.js  Uygulama durumu ve basit olay yayıncısı
  ui/                 Her ekran ayrı modülde (collection, form, detail, lists, discover, stats, profiles, settings…)
scripts/
  sw-version.js       Service worker önbellek sürümünü dosya içeriklerinden üretir (npm run sw:version)
  screenshots.js      README ekran görüntülerini üretir (npm run screenshots)
docs/screenshots/     README görselleri
tests/
  unit/               Saf mantık testleri (Node yerleşik test aracı)
  contract/           Gerçek TMDB API'sine karşı sözleşme testi (anahtar yoksa atlanır)
  e2e/                Kullanıcı gözünden uçtan uca testler (Playwright), erişilebilirlik ve performans
  fixtures/           TMDB'nin sahte (mock) karşılığı — testler gerçek API'ye gitmez
```

## Güvenlik

- Kullanıcıdan ve yedek dosyalarından gelen tüm veriler ekrana basılmadan önce kaçışlanır; yedekten yüklenen alanlar beklenen türe zorlanır.
- Sayfada bir **İçerik Güvenlik Politikası (CSP)** tanımlı: yalnızca projenin kendi JavaScript dosyaları çalışabilir; satır içi `<script>` ve HTML'e gömülü olay işleyicileri (`onclick` vb.) engellenir. İlerleme ve istatistik çubuklarının genişliği satır içi stille verildiği için `style-src` tarafında `'unsafe-inline'` açık bırakıldı.
- TMDB API anahtarı koda gömülü değildir (Ayarlar veya git'e eklenmeyen `config.js`).

## Testler

```bash
npm install                          # yalnızca test araçları (uygulamanın kendisi bağımlılıksız)
npm test                             # birim testleri (~1 sn)
npx playwright install chromium      # ilk seferde
npm run test:e2e                     # uçtan uca testler: masaüstü + mobil, erişilebilirlik (axe + kontrast), performans, PWA/çevrimdışı, CSP
TMDB_API_KEY=anahtarın npm run test:contract   # isteğe bağlı: gerçek TMDB yanıt biçimini doğrular
```

GitHub Actions her push ve pull request'te tüm testleri otomatik çalıştırır. Depo ayarlarına `TMDB_API_KEY` adlı bir secret eklersen sözleşme testi de çalışır.

Uygulama dosyalarını değiştirdikten sonra `npm run sw:version` çalıştır; service worker'ın önbellek sürümü içerikten yeniden üretilir (unutulursa birim testi hatırlatır).

## Teşekkür

Film ve dizi verileri [TMDB](https://www.themoviedb.org/) tarafından sağlanır. Bu ürün TMDB API'sini kullanır, ancak TMDB tarafından onaylanmış veya sertifikalandırılmış değildir. Yayın platformu verileri JustWatch'a aittir.

## Lisans

[MIT](LICENSE) © 2026 Oğulcan Utku Çal

---

Geliştiren: [Utku Çal](https://github.com/UtkuCal)
