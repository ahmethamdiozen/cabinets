# Kesim listesi ve kertikli dolap — tasarım

## Amaç
Aşama 1'den sonra kullanıcının iki isteği:
1. **Projeden bağımsız kesim planı.** Amca bazen dolap modeli kurmadan, kendi aldığı ölçülerle "bu parçaları plakadan nasıl keserim" diye bakmak istiyor.
2. **Kertikli dolaplar.** Dolaplar kolona, kirişe veya boruya denk gelince dikdörtgen prizma olmuyor; arkadan bir bölüm "yeniyor". Kertik her yerde olabilir (köşede kolon, üst dolabın üstünde kiriş, ortada kolon). Amca değen her parçayı (yan, taban, tavan, raf, dikme) kertiyor. Girintinin arkaya bakan yüzünü arkalıkla, diğer yüzlerini normal 18 mm parçayla kapatıyor. Bugün bu hesabı kafadan yapıyor; programın bu hesabı onun yerine yapması lazım.

Sıra (kullanıcıyla anlaşıldı): önce kesim listesi, sonra kertik.

## Hedefler
- Kesim listesi sayfası: malzeme/plaka seç, parçaları boy × en × adet (+ isteğe bağlı ad, damar kilidi) yaz, kesim planını mevcut ekranla aynı biçimde gör (boyuna/enine karşılaştırma, çizim, adım adım talimat, artıklar, yazdır). Listeler isimle kaydedilir.
- Modüllere bir veya birden çok kertik eklenebilir. Program kertilecek parçaları, kertiğin parçadaki yerini, kapama parçalarını ve bölünen arkalığı kendisi hesaplar (**A yolu**).
- Modüle elle **ek parça** ve **not** eklenebilir (**B yolu**). Program kurala uymayan durumlarda amcanın kendi düzeltmesini yapabilmesini sağlar.

## Hedef dışı (bu sürümde yok)
- Önden veya yandan giren kertik (kertik hep arkadan girer, kullanıcı itiraz etmedi).
- Eğik veya dikdörtgen olmayan kertik.
- Birbirine değen veya üst üste binen kertikler (hata olarak gösterilir).
- Kertik bölgesindeki artığın kesim planında malzeme olarak kullanılması: kertikli parça plakadan tam dikdörtgen kesilir, kertik sonra dekupajla açılır (daire testere iç köşe kesemez).
- Kesim listesini dosyaya kaydetme / başka cihaza taşıma.
- Kapaklarda kertik.

## Olmaması gerekenler
- Sessizce yanlış ölçü: kertik yüzünden sıfır/eksi ölçü çıkan her durum Türkçe hatayla durur.
- Eski projelerin veya dışa aktarılmış dosyaların açılmaması: yeni alanlar isteğe bağlıdır, `schemaVersion` 1 kalır.

## Yaklaşımlar
- **A) Otomatik kertik (seçildi):** kertik modülde tanımlanır, program bütün etkilenen parçaları ve kapamaları çıkarır. En değerli olanı ve en büyük iş.
- **B) Elle not ve ek parça (A'ya ek olarak seçildi):** kuralın tutmadığı durumlar için kaçış yolu.
- C) Kertikli dolabı tamamen kesim listesine elle girmek: zaten kesim listesiyle mümkün olacak, ayrı bir iş gerektirmiyor.

Kesim listesi için tek mantıklı yol var: ayrı bir sayfa, mevcut kesim planı bileşenlerini paylaşır.

---

## 1. Kesim listesi

**Ekranlar:** üst menüde "Kesim listesi" bağlantısı.
- `#/kesim-listesi`: kayıtlı listeler (ad, parça sayısı, tarih), "Yeni liste", silme.
- `#/kesim-listesi/:id`: düzenleme ve sonuç.

**Veri:** Dexie'de yeni `cutLists` tablosu (DB sürüm 2, eski tablolar aynı kalır).
```ts
interface CutListRow { id: string; name: string; length: number; width: number; qty: number; grainLocked: boolean }
interface CutList {
  schemaVersion: 1; id: string; name: string; createdAt: number; updatedAt: number
  material: Material   // listenin kendi kopyası
  kerf: number; trim: number
  rows: CutListRow[]
}
```
- Yeni liste varsayılan ayarlardan başlar: gövde malzemesinin kopyası, testere kalınlığı, kenar tıraşı.
- Malzeme alanları sayfada düzenlenir (ad, kalınlık, plaka boyu, plaka eni, damarlı). Kayıtlı malzemelerden biri seçilince bu alanlara kopyalanır.
- Parça satırları: Ad (isteğe bağlı), Boy, En, Adet, Damar kilidi; satır ekle/sil. Telefonda hızlı giriş için son satırda "Ekle" bir sonraki satırı açar ve odağı Boy'a taşır.
- Ölçüsü 0 olan ya da adedi 1'den küçük satırlar hesaba katılmaz ve satırın yanında işaretlenir.
- Sonuç: satır numarası parça numarasıdır. Kesim planı Aşama 1'deki `MaterialPlan` görünümünün aynısıdır. Bu görünüm proje ve liste arasında paylaşılan bir bileşene çıkarılır (girdi: `CutJob` + numara açıklamaları).
- Yazdır: liste (numara, ad, ölçü, adet) ve plakalar.

## 2. Kertik (A yolu)

### Veri
```ts
interface Notch { id: string; x: number; width: number; y: number; height: number; depth: number }
// CabinetModule'e isteğe bağlı: notches?: Notch[]
```
Koordinatlar dolaba **önden bakınca**:
- `x`: gövdenin sol dış yüzünden kertiğin sol kenarına.
- `y`: **gövde altından** (ayak hariç) kertiğin alt kenarına.
- `depth`: arkadan içeri doğru.

Ekranda "Soldan", "En", "Gövde altından", "Yükseklik", "Derinlik" diye görünür.

Hızlı ön ayarlar: "Sağ arka köşede kolon", "Sol arka köşede kolon", "Üstte kiriş", "Altta boru". Bunlar konumu boydan boya ya da köşeye yaslı doldurur, ölçüleri 100 × 100 başlatır; kullanıcı ölçüyü değiştirir.

### Kural (kullanıcı örnekle onayladı)
Tanımlar: T = gövde kalınlığı, tb = arkalık kalınlığı, a = arkalık geri payı, Hc = gövde yüksekliği, D = derinlik, W = en.

Kertik kutusu: **N** = `[x0, x1] × [y0, y1] × [D − d, D]`, gövdenin dış kutusuna kırpılır.

Bir yüz, gövdenin dış sınırında değilse **iç yüzdür**:
- sol iç: x0 > 0
- sağ iç: x1 < W
- alt iç: y0 > 0
- üst iç: y1 < Hc

Ön yüz her zaman iç yüzdür.

**Genişletilmiş kutu E:** N her iç x/y yüzünde T kadar, önde tb kadar büyütülür, yani `z ∈ [D − d − tb, D]`. Kapama parçaları ve kertik arkalığı bu kabukta durur.

1. **Gövde parçaları** (yanlar, taban, tavan, kuşaklar, orta dikmeler, raflar) 3B kutu olarak ele alınır ve E ile kesiştirilir. Kesişim parçanın kendi düzlemine izdüşürülür; çıkan dikdörtgen "kesilecek bölge"dir.
2. **Dikey kapama** (gövde malzemesi, ad "Kertik kapama (dikey)"), her iç x yüzü için bir tane:
   - kalınlık T, N'nin dışında: `[x0 − T, x0]` ya da `[x1, x1 + T]`;
   - yükseklik `[E.y0, E.y1] ∩ [0, Hc]`: E ile kertilen taban/tavanın yanından boydan boya iner, böylece köşede boşluk kalmaz;
   - derinlik d.
3. **Yatay kapama** (gövde malzemesi, ad "Kertik kapama (yatay)"), her iç y yüzü için bir tane:
   - kalınlık T, N'nin dışında;
   - en `[x0, x1] ∩ [0, W]`: dikey kapamaların arasında kalır, kenara yaslıysa E ile kertilen yanın yanından dış yüze kadar uzanır;
   - derinlik d.
4. **Kertik arkalığı** (arkalık malzemesi, ad "Kertik arkalığı"):
   - `[E.x0, E.x1] ∩ [0, W]` × `[E.y0, E.y1] ∩ [0, Hc]`;
   - her kenardan a kadar küçük;
   - kapamaların ön kenarına çakılır.
5. **Ana arkalık:** `[a, W − a] × [a, Hc − a]` dikdörtgeninden N'nin ön izdüşümü `[x0, x1] × [y0, y1]` çıkarılır.

**Kesilecek bölgenin parçaya etkisi** (1. ve 5. adımlar için):

| Durum | Sonuç |
|---|---|
| Bölge yok | Parça aynen kalır. |
| Parçanın tamamını kaplıyor | Parça listeden düşer. |
| Bir eksende boydan boya, bir kenara yaslı | Parça kısalır, dikdörtgen kalır. Örnek: kolon boydan boya inince sağ yan sığlaşır. |
| Bir eksende boydan boya, ortada | Parça iki dikdörtgene bölünür, adları "(1)" ve "(2)" eklenir. |
| Diğer her durum | Parça **kertikli** olur. Dış ölçüsü değişmez, üzerine kertik bilgisi yazılır. |

**Kertik bilgisinin metni.** Kenar adları parça tipine göre değişir:
- yan ve dikme: alt/üst, ön/arka;
- yatay parçalar: sol/sağ, ön/arka;
- arkalık: sol/sağ, alt/üst.

Biçim:
- İki kenara değiyorsa: `sağ arka köşeden 100 × 108 kertik` (önce birinci kenar boyunca ölçü).
- Bir kenara değiyorsa: `arka kenardan, alttan 200 mm yukarıda 150 × 108 kertik`.

**Örnek 1** (kullanıcının onayladığı örneğin dikey kapama düzeltilmiş hâli) — üst dolap 600×700×320, T=18, tb=8, a=2; sağ arka köşede boydan boya 100×100 kolon:

| Parça | Ölçü | Kertik |
|---|---|---|
| Yan (sağ) | 700 × 212 | yok, sığlaşır |
| Taban, tavan | 564 × 320 | sağ arka köşeden 100 × 108 |
| Raf | 563 × 300 | sağ arka köşeden 99,5 × 108 |
| Kertik kapama (dikey) | 700 × 100 | — |
| Kertik arkalığı | 696 × 114 | — |
| Ana arkalık | 696 × 498 | — |

**Örnek 2** — aynı dolap, üstte boydan boya kiriş (yükseklik 150, derinlik 100):

| Parça | Ölçü | Kertik |
|---|---|---|
| Yanlar | 700 × 320 | arka üst köşeden 168 × 108 |
| Tavan | 564 × 212 | yok, sığlaşır |
| Kertik kapama (yatay) | 600 × 100 | — |
| Kertik arkalığı | 164 × 596 | — |
| Ana arkalık | 548 × 596 | — |

### Görünüşler (kullanıcı isteği)
Kullanıcı dolabın her yönden nasıl göründüğünü uygulamada görüp, yanlış bir şey varsa ayarları veya elle düzeltmeleri oradan yapmak istiyor.
- Gövde hesabı her parçayı **3B kutu listesi** olarak üretir (`Box3 = {x0,x1,y0,y1,z0,z1}`, mm, dolap koordinatlarında). Kertikli parça, dış kutusundan kesilecek bölge çıkarılınca kalan kutulardır. Parça listesi ve çizimler aynı kutulardan türetilir, ikisi birbirini tutmak zorundadır.
- Modül düzenleyicide dört görünüş sekmesi: **Önden, Yandan (sağdan), Üstten, Alttan**. Her görünüş, kutuların o yöne dik izdüşümüdür. Uzaktaki parçalar önce çizilir, yakındakiler üstüne. Kertik bölgesi taralı, ölçüler kenarlarda yazılı.
- Kapaklar yalnız önden görünüşte, kesik çizgiyle.
- Bir parçaya dokunulunca adı ve ölçüsü (parça listesindeki gibi) görünüşün altında gösterilir.
- Kullanıcı kertiklerin ve kapamaların yerini en çok bu çizimlerden kontrol edecek; bu yüzden çizim yanlışsa liste de yanlıştır, ayrı bir doğrulama gerekmez.

### Doğrulama hataları (Türkçe)
- Bir ölçü ≤ 0, ya da derinlik ≥ D: "Kertik ölçüleri sıfırdan büyük, derinlik dolap derinliğinden küçük olmalı".
- Kertik gövdenin dışına taşıyor: "Kertik dolabın dışına taşıyor".
- İki kertiğin E kutuları kesişiyor: "Kertikler birbirine değmemeli".
- Kural sonucu herhangi bir parçada ölçü ≤ 0: mevcut "Bu ölçülerle … sıfır veya eksi çıkıyor" mesajı.

### Parça listesi, birleştirme, kesim planı
- `Part`'a isteğe bağlı `notches?: PartNotch[]` (parça düzleminde dikdörtgen + metin) ve `note?: string` eklenir.
- Kertikli parçalar kertiksiz parçalarla birleşmez. Birleştirme anahtarına kertik imzası girer.
- Parça listesinde "Nerede" sütununun altında kertik metni ve not görünür.
- Kesim planına kertikli parça dış ölçüsüyle girer. Numara açıklamasında "kertikli" yazar. Çizimde kertik bölgesi taranmış gösterilir.

## 3. Elle ek parça ve not (B yolu)
- `CabinetModule`'e isteğe bağlı `extraParts?: { id; name; length; width; qty; materialId; note }[]`.
- Modül düzenleyicide "Ek parçalar" bölümü: satır ekle/sil. Adetler modül adediyle çarpılır, listede ve kesim planında normal parça gibi yer alır.
- Notu parça listesinde parçanın yanında görünür.

## Kısıtlar
- Aşama 1'in global kısıtları geçerli: mm, virgül, Türkçe, 44 px dokunma, sunucu yok, GitHub Pages, giyotin kesim.
- `parseProjectFile` yeni isteğe bağlı alanları kabul eder ve doğrular, eski dosyalar açılır.
- Mevcut 61 test yeşil kalır.

## Kurucuya bırakılanlar
- Ekran yerleşimi, metinlerin son hâli, dosya bölümlenmesi.
- Kertik metninde ölçü sırasının tam ifadesi (örneklerdeki biçime yakın olmak şartıyla).

Her iki örnekte de boşluk kalmadığı kontrol edildi. Örnek 1'de taban ve tavan E ile kertilir; dikey kapama ve kertik arkalığı bu boşluğu boydan boya doldurur. Geriye yalnızca kolonun kendisi kalır.

## Benim kararlarım (kullanıcı kontrol etmeli)
- Kapama parçaları, kertilen gövde parçalarının yanından dış yüze kadar uzanır (dış ölçü esaslı). Kullanıcıya ilk gösterilen 664'lük kapama tutarsızdı ve 700 olarak düzeltildi; kullanıcı dış ölçü esaslı hâli uygun buldu.
- `y` (gövde altından) ayaksız ölçülür. Alt dolapta yerden ölçen amca ayak yüksekliğini düşmeli; ekranda etiket bunu söyler.
- Ön ayarların başlangıç ölçüsü 100 × 100, derinliği 100.
- Kesim listesi dosyaya kaydedilmiyor, sadece cihazda.
