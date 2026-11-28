# Dolap Hesap — Marangoz için ölçü, malzeme ve kesim planı uygulaması

## Bağlam (neden)
Kullanıcının amcası marangoz. Mutfak dolabı, gardırop, banyo/TV ünitesi ve her türlü özel ölçü iş yapıyor; plakaları **kendisi daire testereyle** kesiyor. Bugün her şeyi kağıt-kalemle yapıyor ve şu dört yerde zorlanıyor:
1. Parça ve kapak ölçülerini çıkarmak (uzun sürüyor, hata oluyor)
2. Parçaları plakaya yerleştirmek (fire fazla çıkıyor)
3. Kaç plaka alacağını bilmek
4. Müşteriye fiyat vermek

Amaç: dolabın dış ölçüsü ve birkaç seçim girildiğinde bu dört işi onun yerine yapan, **telefonda ve bilgisayarda açılan, GitHub Pages'ta yayınlanan, Türkçe** bir uygulama. Cutlist Optimizer gibi hazır programlar parça listesini senden ister. Bu programın farkı, parçaları **dolap ölçüsünden amcanın kurallarıyla kendisi çıkarması**.

## Kullanıcıyla netleşenler
- Kesim: kendisi, **daire testere / el testeresi** → plan **giyotin** olmalı, yani her kesim bir uçtan öbür uca düz gidecek. Adım sayısı az olmalı, kolay takip edilmeli.
- Cihaz: telefon + bilgisayar, **GitHub Pages** (sunucu yok).
- İş yapısı: **proje = birkaç modül** (örn. "Ahmet Bey mutfak": 6 alt, 5 üst, 1 boy). Bir projedeki bütün modüller tek kesim planında birleşir.
- Malzemeler: 18 mm sunta / MDF-Lam gövde, lake / boyalı MDF kapak, kontrplak / masif (damarlı), ince arkalık.
- Gövde birleşimi: **dolaba göre değişiyor** → modül başına seçilir: "yanlar boydan" ya da "taban/tavan boydan".
- Arkalık: **arkadan çakma**.
- Kapak tipleri: tam bini, yarım bini, gömme, sürgülü.
- Ekstralar: kenar bandı metresi, hırdavat adedi, damar yönü, müşteriye teklif.
- Kayıt: **sadece cihazda** (internet gerekmez). Projeler cihazlar arasında JSON dosyasıyla taşınır.
- **Aşamalı** gidilecek.

## Yaklaşım (seçilen)
Kurulabilir web uygulaması (PWA): **Vite + React + TypeScript**. Bütün hesaplar ve kesim optimizasyonu tarayıcıda çalışır, GitHub Pages'tan yayınlanır.
Elenenler: Python sunucu (sunucu ve internet ister, "sadece cihazda" ve Pages ile çelişiyor), Excel/Sheets (kesim planı ve telefonda kullanım zayıf).

## Teknik kararlar (benim kararlarım)
- Vite + React + TS. Pages'ta sayfa yönlendirmesi sorun çıkarmasın diye `HashRouter`. `vite.config.ts` içinde `base: '/<repo-adı>/'`.
- Durum yönetimi: Zustand. Kalıcı kayıt: IndexedDB (Dexie). Projeyi JSON olarak dışa/içe aktarma.
- Çevrimdışı çalışma ve "ana ekrana ekle": `vite-plugin-pwa`.
- Kesim planı çizimi: SVG. Yazdırma ve PDF: `@media print` stili + `window.print()`, ek kütüphane yok.
- Optimizasyon bir **Web Worker** içinde çalışır, arayüz donmaz.
- Testler: Vitest (formüller ve optimizasyon için).
- Yayın: GitHub Actions → `actions/deploy-pages`.
- Birim her yerde **mm**. Arayüz Türkçe, büyük dokunma alanları (atölyede telefonla kullanım).

## Klasör yapısı
```
src/
  domain/
    types.ts          # Project, Module, Part, Material, Settings, EdgeBand, Hardware
    settings.ts       # varsayılan ölçüler/paylar (hepsi ayarlardan değişir)
    modules/          # modül tipine göre parça üreticiler
      box.ts          # ortak gövde: yan/taban/tavan/arkalık/raf/dikme
      kitchenBase.ts  # alt dolap: kuşaklar, baza/ayak
      kitchenWall.ts  # üst dolap
      tall.ts         # boy dolabı
      wardrobe.ts     # gardırop (bölmeli, sürgülü/menteşeli)
      custom.ts       # serbest kutu
    doors.ts          # kenar bazlı bindirme modeli + sürgülü kapak
    edging.ts         # bant kenarları ve metre (Aşama 2)
    hardware.ts       # menteşe/ray/kulp/ayak/pim adedi (Aşama 2)
    pricing.ts        # maliyet + kâr → teklif (Aşama 2)
  optimizer/
    guillotine.ts     # şerit tabanlı giyotin yerleşim
    strategies.ts     # yön × sıralama kombinasyonları, en iyiyi seç
    cutSequence.ts    # kesim adımları metni
    worker.ts
  storage/db.ts
  ui/pages/           # Projeler, Proje, Modül düzenle, Parça listesi, Kesim planı, Teklif, Ayarlar
  ui/components/      # SheetSvg, CabinetPreview (önden basit çizim), NumberInput
```

## Hesap kuralları (varsayılanlar ayarlardan değişir)
T = gövde kalınlığı (18), W/H/D = dış en/boy/derinlik.
- **Yanlar boydan:** Yan = H × D (2 adet); Taban/Tavan = (W − 2T) × D.
- **Taban/tavan boydan:** Taban/Tavan = W × D; Yan = (H − 2T) × D.
- **Alt dolap:** tavan yerine 2 kuşak, (W − 2T) × 100 (ön + arka). Ayak/baza yüksekliği H'den düşülür.
- **Arkalık (çakma):** (W − 2·a) × (H − 2·a), a = geri pay (2 mm). Malzemesi ayrı (8 mm MDF / 3 mm duralit).
- **Raf:** (W − 2T − 1) × (D − arkalık kalınlığı − ön geri 20). Sayısı modülde girilir.
- **Orta dikme / bölme:** iç boy × (D − arkalık kalınlığı).
- **Kapaklar:** her kapak kenarı için bindirme modu var:
  - tam: kenar = dış kenar − b/2
  - yarım: kenar = dış kenar − T/2 − b/2 (ortak yanlı komşu modüller)
  - gömme: kenar = iç kenar + b
  - b = boşluk (3 mm), iki kapak arası ara boşluk 3 mm.
  - Kapak sayısı: W > 600 ise 2 kapak (eşik ayarlanabilir, elle de değiştirilebilir).
- **Sürgülü:** kapak eni = (iç en + (n−1)·bindirme)/n. Kapak boyu = iç boy − ray payı. Ray profili ayarlardan (bindirme, alt/üst pay).
- Her parça şunları taşır: modül adı, parça adı, en × boy, adet, malzeme, **damar kilidi** (dönemez) ve 4 kenar için bant bilgisi.

## Kesim optimizasyonu (daire testere için giyotin)
- Plaka ayarları: ölçü (2100×2800, 1830×3660 …), kalınlık, **damarlı mı** (damar uzun kenar boyunca), kenar tıraşı (10 mm/kenar), testere kalınlığı (kerf 3,2 mm).
- Her **malzeme ayrı** optimize edilir (gövde sunta, kapak MDF, arkalık ayrı).
- Algoritma, 3 aşamalı şerit yöntemi:
  1. Plaka şeritlere bölünür.
  2. Şeritten parçalar kesilir.
  3. Gerekirse parça yüksekliğinde son bir kesim yapılır (aynı şeritte üst üste parçalar).
- Denenen stratejiler: **şerit yönü boyuna / enine × sıralama (yükseklik↓, alan↓, en↓) × first-fit / best-fit**. Damar kilitli parçalar döndürülmez, diğerleri iki yönde de denenir.
- En iyi sonuç şu sırayla seçilir: plaka sayısı → son plakada kalan en büyük kullanılabilir artık → kesim adedi.
- "Hangi yönde kesersem daha iyi?" sorusunun cevabı: ekranda **boyuna ve enine sonuçlar yan yana** gösterilir (plaka sayısı, fire %, kesim adedi), en iyisi işaretlenir.
- Çıktı:
  - her plaka için numaralı SVG çizim,
  - sıralı kesim talimatı ("1) Plakayı 2800 boyunca 568'den kes → şerit A …"),
  - artık parça listesi.

## Aşamalar
**Aşama 1 (ilk teslim, amcan gerçek bir işte deneyecek)**
- Proje listesi, proje oluşturma, modül ekleme/düzenleme/kopyalama (bütün modül tipleri + serbest kutu).
- Modül başına birleşim tipi, raf/dikme sayısı, kapak tipi ve adedi.
- Parça listesi: malzemeye göre gruplu, aynı ölçüdeki parçalar birleştirilmiş. Yazdırılabilir.
- Malzeme/plaka ayarları, kesim planı (yön karşılaştırmalı), plaka sayısı.
- IndexedDB kaydı, JSON dışa/içe aktarma, PWA, GitHub Pages yayını.

**Aşama 2**
- Kenar bandı: parça tipine göre varsayılan kenarlar (yan/taban/raf: ön; kapak: 4 kenar), elle değişebilir. Bant kalınlığı düşümü (2 mm PVC ise ebattan düşülür). Bant tipine göre toplam metre (+%10 fire).
- Hırdavat: menteşe (kapak boyu ≤900: 2, ≤1600: 3, ≤2000: 4, üstü 5), kulp/kapak, ayak (4/alt modül), raf pimi (4/raf), sürgü ray takımı.
- Fiyat listesi (plaka, bant m, hırdavat adet, işçilik), kâr oranı → yazdırılabilir **müşteri teklifi**.

**Aşama 3**
- Çekmeceler (kutu ve ön ölçüleri), yarım bini komşuluğunun otomatik algılanması, artık parça stoku (bir sonraki işte önce artıklar kullanılır), etiket çıktısı.

## Başlarken yapılacaklar
1. `git init`, tasarım dokümanını `docs/superpowers/specs/2026-11-28-dolap-hesap-design.md` olarak yaz (bu planın içeriği).
2. superpowers:writing-plans ile Aşama 1'in görev listesini çıkar, TDD ile ilerle. Önce `domain/` ve `optimizer/` (saf fonksiyonlar, testli), sonra arayüz.
3. GitHub repo adı ve hesabı yayın adımında kullanıcıya sorulacak.

## Doğrulama
- **Formül testleri (Vitest):** elle hesaplanmış örnekler. Örn. 600×720×560 alt dolap, yanlar boydan, T=18 → Yan 720×560 ×2, Taban 564×560, kuşak 564×100 ×2, arkalık 596×716, tam bini tek kapak 597×717. Her kapak tipi ve gövde birleşimi için ayrı test.
- **Optimizasyon testleri:** rastgele parça setleriyle değişmez kurallar: parçalar çakışmıyor, plaka sınırı içinde, kerf ve tıraş payı bırakılmış, damar kilitli parça dönmemiş, her kesim giyotin. Bilinen örnekte plaka sayısı ≤ beklenen.
- `npm run test`, `npm run build`, `npm run preview` → telefon genişliğinde (375 px) ve masaüstünde elle deneme: örnek mutfak projesi gir, parça listesi + kesim planı + yazdır.
- Pages'a yayın sonrası telefondan aç, ana ekrana ekle, uçak modunda açılıp çalıştığını kontrol et.
- Son kontrol: amcan bir eski işinin ölçülerini girer, programın çıkardığını kendi kağıt hesabıyla karşılaştırır.
