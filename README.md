# Dolap Hesap

Marangozlar için dolap hesap aracı. Dolabın dış ölçülerini ve birkaç seçimi girersiniz; program şunları çıkarır:

- gövde ve kapak parça listesi (aynı ölçüdeki parçalar birleştirilmiş); bütün proje ya da tek bir dolap için,
- **çekmeceler ve fırın dolabı:** dolabın önü alttan üste katlara bölünür (çekmece, kapak, ankastre fırın, açık raf), kat boyları elle girilir ya da eşitlenir. Çekmece kutusu parçaları seçilen ray sistemine göre çıkar (sunta kutu + gizli ray, teleskopik ray ya da metal yanlı kutu; paylar proje ayarlarında). Fırın dolabında fırın tablası ve altta dar çekmece vardır,
- hırdavat listesi: menteşe, çekmece rayı (boyuyla), kulp, raf pimi,
- malzeme başına kaç plaka gideceği,
- daire testereyle kesilebilecek kesim planı: her kesim uçtan uca düz, boyuna ve enine sonuçlar yan yana, adım adım kesim talimatı.
- **Yerleşim:** odanın duvarlarını ölçü ve dönüş açısıyla girip (pencere, kapı dahil) dolapları üstten planda sürükleyerek yerleştirme. Dolaplar duvara ve komşu dolaba yapışır, çakışmalar uyarılır; tezgah ve dolgu ölçüleri çıkar. Her duvarın ölçülü önden görünüşü yazdırılabilir, 3B görünüm döndürülüp PNG olarak kaydedilebilir. Buzdolabı, bulaşık/çamaşır makinesi, fırın, ocak, eviye ve davlumbaz da yerleştirilir (planda, görünüşte ve 3B'de çizilir). Dolgular istenirse parça listesine ve kesim planına eklenir; tezgah ölçüleri parça listesinde sipariş için yazılır. Yerleşimde geri al / yinele (Ctrl/⌘+Z) vardır.

Her şey telefonda veya bilgisayarda, tarayıcının içinde çalışır. İnternet gerekmez, projeler o cihazda saklanır. Başka cihaza taşımak için proje sayfasında **Dosyaya kaydet**, diğer cihazda **Dosyadan aç**.

## Telefona uygulama gibi eklemek

- **Android (Chrome):** sayfayı açın → sağ üstteki menü → *Ana ekrana ekle*.
- **iPhone (Safari):** sayfayı açın → paylaş düğmesi → *Ana Ekrana Ekle*.

Bir kez açıldıktan sonra internetsiz de çalışır.

## Geliştirme

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # testler
npm run build    # yayın paketi (dist/)
```

## GitHub Pages'ta yayınlama

1. Projeyi GitHub'a gönderin (`main` dalı).
2. Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçin.
3. `main`'e her gönderimde `.github/workflows/deploy.yml` testleri çalıştırır, uygulamayı derler ve yayınlar. Adres: `https://<kullanıcı>.github.io/<depo-adı>/`.
