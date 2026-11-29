# Yerleşim (oda planı + duvar görünüşleri + 3D önizleme)

## Bağlam
Uygulama bugün modülleri tek tek hesaplıyor; bir projedeki dolapların odada **nerede durduğunu** gösteren bir yer yok. Marangozun bir mutfağı müşteriye göstermesi, dolapların duvara sığıp sığmadığını, tezgah ve dolgu ölçülerini görmesi gerekiyor. Hedef: projeye **“Yerleşim”** sekmesi. Önce üstten 2D plan (sürükle-bırak), sonra duvar duvar önden görünüş, en son 3D önizleme.

Kullanıcıyla netleşenler:
- 2D plan (sürükleme burada) + duvar önden görünüşleri, **3D önizleme en son aşamada**.
- Serbest duvar çizimi: **ölçü + dönüş açısı** ile duvar duvar girilir, köşe noktaları planda sürüklenerek de düzeltilebilir.
- Duvarlarda **pencere + kapı** boşlukları var (konum, en, yükseklik, yerden yükseklik).
- Adedi >1 olan modülün **her adedi ayrı yerleşir**.
- Ekstralar: mıknatıslı yaslama + çakışma uyarısı, tezgah + dolgu ölçüsü, duvar önden görünüşü (yazdırılabilir), renk görünümü (**proje varsayılanı + modül bazında**).
- Üst dolap varsayılanı alt kenarı yerden 1450 mm, yerleşim başına değiştirilebilir. Tezgah kalınlığı 40, önden taşma 20 (yerleşim ayarı).

Elimizdeki hazır parçalar (yeniden kullanılacak):
- `buildModuleGeometry` + `pieceBoxes` (`src/domain/modules/geometry.ts`): her parça dolap koordinatlarında `Box3` (x soldan, y gövde altından yukarı, z önden arkaya; arkalık z = D..D+tb). 3D sahnenin doğrudan kaynağı.
- `projectView(geo, m, s, 'front')` (`src/domain/views.ts`): modülün önden dikdörtgenleri → duvar görünüşünde dolap çizimi.
- `carcassGeometry` (`src/domain/modules/box.ts`): T, Hc (ayak hariç gövde yüksekliği).
- `resolveDoorCount` / kapak düşümleri (`src/domain/doors.ts`).
- `useProject().update` (`src/ui/hooks/useProject.ts`), `NumberInput`/`TextInput`, `download` kalıbı (`ProjectPage.tsx`), `.preview`/`.view-tabs` stilleri.

## Veri modeli (`src/domain/types.ts`)
Hepsi isteğe bağlı alan → `schemaVersion: 1` kalır, eski projeler bozulmaz (kertik eklerken yapılanın aynısı).

```ts
interface WallOpening { id; kind: 'window' | 'door'; offset; width; height; sill }  // offset duvar başından, sill yerden (kapıda 0)
interface Wall { id; length; turn; thickness; openings: WallOpening[] }            // turn: bir önceki duvara göre derece, + = sağa
interface Placement { id; moduleId; instance; x; y; rotation; elevation }           // x,y: arka-sol alt köşe (plan, mm, y aşağı); rotation derece; elevation: yerden (ayak dahil) alt kenar
interface ColorChoice { carcass?: string; door?: string }                           // renk preset id
interface Layout {
  roomHeight: number; walls: Wall[]; placements: Placement[]
  wallCabinetElevation: number            // 1450
  countertop: { thickness: number; overhang: number; color: string }  // 40, 20
  colors: { carcass: string; door: string }
}
Project.layout?: Layout
CabinetModule.colors?: ColorChoice
```
Kurallar: duvarlar (0,0)'dan doğuya başlayan zincir; sağa dönüş = saat yönü, iç taraf = yürüyüş yönünün sağı (dönüş toplamı negatifse sol). Kalınlık dışa çizilir; girilen uzunluk iç yüz ölçüsüdür (metreyle ölçülen). Dolabın genişlik ekseni `rotation` yönünde, önü bunun +90°'si (duvarın içi). Modül silinince / adet azalınca yerleşimler okumada süzülür, silmede temizlenir. “Kopyala” yerleşim kopyalamaz (yeni modül yerleştirilmemişler listesine düşer).

## Domain (saf fonksiyon, testli) — `src/domain/layout/`
- `room.ts`: `wallSegments(walls)` (başlangıç/bitiş noktası, yön, iç normal), `closeRoom(walls)` (son noktadan başa kapanış duvarı: uzunluk + dönüş hesapla, ekle), `closureGap(walls)` (ölçü hatası göstergesi: “kapanmıyor, 12 mm fark”), `moveCorner(walls, i, p)` (köşe sürüklemesini uzunluk/dönüşe geri çevirir, id/boşluk/kalınlık korunur).
- `placement.ts`: `instancesOf(project)` (adet açılımı, yerleşmiş/yerleşmemiş), `footprint(m, s, pl)` (planda dönük dikdörtgen: genişlik × (D + arkalık kalınlığı)), `heightRange` (elevation .. elevation + height), `defaultElevation(kind, layout)` (üst dolap 1450, diğerleri 0), `snap(pl, …)`: 150 mm içindeki en yakın duvara arkasını yaslar ve açıyı eşitler, duvar boyunca uca ve komşu dolap kenarlarına 60 mm içinde yapışır; `attachedWall(pl)` (sırtı duvarda mı, duvar üzerindeki u aralığı).
- `conflicts.ts`: dolap–dolap çakışması (plan SAT örtüşmesi **ve** yükseklik aralığı örtüşmesi; yüz yüze değmek çakışma değil, `EPS`), dolap–pencere/kapı çakışması, oda dışına taşma.
- `runs.ts`: duvar başına sıralar (alt sıra: `kitchenBase`, üst sıra: `kitchenWall`; boy dolabı ikisini de böler). **Dolgular**: ardışık dolaplar arası ve dolap–duvar ucu arası boşluk; ≤150 mm “dolgu”, büyükse “boşluk” (cihaz yeri). **Tezgah**: alt sıradaki ≤150 mm boşluklu ardışık dolaplar tek parça; derinlik = en derin dolap + arkalık + kapak kalınlığı + taşma; duvar ucuna dolgu mesafesindeyse uca uzar; köşede iki duvarda da tezgah varsa önceki duvarınki köşeye girer, sonrakini onun derinliği kadar kısaltır. Çıktı: “Duvar 2 tezgah 2435 × 620”.
- `doors.ts` ek: `doorRects(m, s)` → kapakların önden x/y dikdörtgenleri; `doorParts` bunu kullanacak şekilde düzenlenir (mevcut `doors.test.ts` aynen geçmeli, ölçüler tek kaynaktan).
- `colors.ts`: hazır renkler (Beyaz lake, Krem, Açık gri, Antrasit, Meşe, Ceviz, Siyah; ahşaplar `grain: true`), `resolveColors(module, layout)`.
- `src/storage/io.ts`: `validLayout` (isteğe bağlı; renk id’si bilinmiyorsa varsayılana düş, placement’ın moduleId’si yoksa at).

## Arayüz
- `ProjectPage.tsx`: yeni sekme **“Yerleşim”** → `yerlesim` rotası; `layout` yoksa “Odayı tanımla” ile varsayılan (4 duvar 3000×2500, yükseklik 2600) oluşturulur. Modül silmede yerleşim temizliği.
- `src/ui/pages/LayoutPage.tsx`: alt sekmeler `Plan | Duvarlar | 3D` (`.view-tabs` stili). Altında: yerleştirilmemiş dolaplar (dokun → ilk boş yere yerleş), uyarılar, tezgah/dolgu özeti.
- `components/layout/RoomEditor.tsx`: duvar listesi (uzunluk, dönüş: sağa 90 / sola 90 / derece, kalınlık), duvar başına “+ pencere / + kapı”, oda yüksekliği, “Odayı kapat”, kapanış farkı uyarısı.
- `components/layout/PlanView.tsx` (SVG): duvarlar (kalınlıklı), açıklıklar, dolaplar (ön kenar kalın çizgi, kısa ad), seçili dolap; pointer olaylarıyla sürükleme (`setPointerCapture`, `touch-action: none`), sürüklerken yalnız yerel durum, bırakınca tek `update` (IndexedDB her harekette yazılmaz). Boşlukta tek parmak kaydırma, iki parmak / tekerlek yakınlaştırma, “Sığdır” düğmesi (`usePanZoom` kancası). Çakışan dolap kırmızı. “Duvar düzenle” modunda köşe tutamakları → `moveCorner`.
- Seçili dolap paneli: 90° döndür (iki yön), yerden yükseklik, renk (gövde/kapak, “proje rengi” seçeneği), “Plandan kaldır”, “Modülü düzenle”.
- `components/layout/WallElevation.tsx` (SVG, yazdırılabilir): duvar seçici; duvar dikdörtgeni + pencere/kapı, o duvara yaslı dolaplar `projectView(...'front')` + `doorRects` ile, ayak, tezgah şeridi; altta zincir ölçü (dolap enleri, dolgular), yanda yükseklik ölçüleri. Projedeki renklerle boyanır.
- Proje ayarlarına renk varsayılanları ve tezgah kalınlık/taşma; modül düzenleyicide renk seçimi (`ModuleEditorPage.tsx`).

## 3D önizleme (son aşama)
- `three` + `@types/three` (react-three-fiber yok, ince sarmalayıcı). `React.lazy` ile ayrı parça; ana paket büyümez, PWA önbelleği js’yi zaten alıyor.
- `components/layout/Scene3D.tsx`: her yerleşim için `pieceBoxes` kutuları → `BoxGeometry` mesh (gövde rengi), `doorRects` → kapak (kapak rengi, kapak tipine göre önde/gömme/sürgülü iki kat), ayak (geri çekik kutu), tezgah kutuları, duvarlar (açıklıklar kesilmiş, yarı saydam / kameraya yakın duvar gizlenir), zemin. Dönüşüm: plan (x,y) → dünya (X, Z), Y yukarı, `rotation` + `elevation + plinthHeight`. OrbitControls (dokunmatik destekli). Ahşap renklere küçük canvas damar dokusu.
- “Görüntüyü kaydet” → PNG indirme (`download` kalıbı), müşteriye göstermek için.

## Aşamalar ve teslim
1. Domain + testler (`room`, `placement`, `conflicts`, `runs`, `doorRects`, `io`), tasarım dokümanı `docs/superpowers/specs/2026-11-29-yerlesim-design.md`.
2. Yerleşim sekmesi: oda düzenleyici + plan + sürükle/yasla + uyarılar + tezgah/dolgu özeti.
3. Duvar önden görünüşleri + renk seçimi.
4. 3D önizleme + görüntü kaydetme.
Her aşama ayrı commit (Türkçe mesaj, mevcut stil).

## Doğrulama
- `npm test`: yeni domain testleri — örn. 4 duvar 3000/2500 sağa 90 → kapanış farkı 0; yanlış ölçüde fark doğru; köşe sürükleme → uzunluk/dönüş; 600’lük dolabı duvara 100 mm yakın bırak → sırtı duvarda, açı eşit, komşuya yapışık; alt + üst dolap aynı plan yerinde ama farklı yükseklikte → çakışma yok; pencereye denk gelen üst dolap → uyarı; 3 alt dolap + 35 mm boşluk → dolgu 35, tezgah uzunluğu doğru; L köşe tezgah kısaltma; `doorRects` alanları `doorParts` ile tutarlı; eski (layout’suz) proje dosyası içe aktarılır.
- `npm run build` + `npm run lint` temiz.
- `npm run dev` + tarayıcıda (Chrome aracı): proje aç → Yerleşim → L mutfak duvarları gir → modülleri yerleştir, sürükle, yapışmayı ve kırmızı çakışmayı gör → Duvarlar sekmesinde ölçüler → 3D’de döndür, PNG kaydet; telefon genişliğinde (390 px) sürükleme ve yakınlaştırma; sayfa yenilenince yerleşim korunuyor; JSON dışa/içe aktarmada yerleşim taşınıyor.

## Ek: cihazlar, dolgu parçaları, geri al (2026-11-29)
- `Layout.appliances?: Appliance[]` (`kind`: fridge, dishwasher, washer, cooker, cooktop, sink, hood; konum + en/derinlik/yükseklik). Katalog `layout/appliances.ts`. Katman (`tier`): buzdolabı boy, bulaşık/çamaşır/fırın alt, ocak/eviye tezgah üstü (`counter`), davlumbaz üst.
- `placedCabinets` dolap ve cihazları ortak `Placed` olarak döndürür (`label`, `tier`, `underCounter`). Tezgah yalnız `underCounter` olanların üstünden geçer (bulaşık/çamaşır evet, solo fırın hayır). Ocak/eviye sıraları bölmez, altlarında tezgah yoksa uyarı verilir.
- Boy dolabı/buzdolabı yanındaki aralık alt ve üst sırada iki kez değil, bir kez ve boyunca sayılır.
- `Layout.fillers?: { toParts, materialId }`: açıksa `fillerParts` dolguları (≥ 5 mm) “Yerleşim – Dolgu” parçası olarak parça listesine ve kesim planına ekler. Tezgahlar parça listesinde ayrı tablo (sipariş için).
- Geri al / yinele: `useLayoutHistory`, yerleşim yazımları yığına girer (60 adım), aynı sayı kutusuna art arda yazım tek adım; Ctrl/⌘+Z, Ctrl/⌘+Shift+Z, Ctrl+Y. Geçmiş sayfada tutulur, kalıcı değildir.
