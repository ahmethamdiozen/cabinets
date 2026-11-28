# Kesim listesi ve kertikli dolap — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Projeden bağımsız kesim listesi sayfası; modüllere otomatik hesaplanan kertikler (kolon/kiriş/boru), elle ek parça/not ve dört yönden görünüş.

**Architecture:** Gövde hesabı 3B kutu modeline taşınır: her parça bir `Box3` + iki eksen (boy/en). Kertik kutuları bu kutuları keser; parça listesi ve çizimler aynı geometriden türetilir. Kesim listesi Aşama 1'in kesim planı görünümünü paylaşılan bir bileşen olarak kullanır.

**Tech Stack:** Mevcut: Vite 8, React 19, TS 7, Dexie 4, Vitest. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-11-28-kesim-listesi-ve-kertik-design.md`

## Global Constraints
- Aşama 1 kısıtları geçerli: birim mm, ekranda virgül, `round1` ile 0,1 mm yuvarlama, Türkçe metin, dokunma hedefi ≥ 44 px, 375 px'te yatay kaydırma yok, sunucu yok, giyotin kesim.
- `schemaVersion` 1 kalır. Yeni alanlar (`notches`, `extraParts`, `Part.notches`, `Part.note`) **isteğe bağlı**; alanı olmayan eski projeler ve dosyalar aynen açılır ve aynı sonucu verir.
- Mevcut 61 testin hepsi değiştirilmeden yeşil kalır (yeni geometri eski ölçüleri birebir üretmeli).
- Koordinatlar: x = soldan sağa (0..W), y = gövde altından yukarı (0..Hc, ayak hariç), z = önden arkaya (0..D). Arkalık gövdenin arkasında: z ∈ [D, D + tb].
- Kural sabitleri (spec): E = N, iç x/y yüzlerde T, önde tb büyütülmüş. Dikey kapama y aralığı `[E.y0,E.y1] ∩ [0,Hc]`, yatay kapama x aralığı `[x0,x1] ∩ [0,W]`, kapama derinliği d (z ∈ [D−d, D]), kertik arkalığı z ∈ [D−d−tb, D−d] ve her kenardan a küçük. Ana arkalıktan N'nin ön izdüşümü çıkarılır.
- Hata metinleri aynen: "Kertik ölçüleri sıfırdan büyük, derinlik dolap derinliğinden küçük olmalı", "Kertik dolabın dışına taşıyor", "Kertikler birbirine değmemeli", "Ek parça ölçüleri ve adedi sıfırdan büyük olmalı".

### Spec'ten bilinçli sapmalar
- Ana arkalığın adı "Arkalık" kalır (spec tablosunda "Ana arkalık"). Mevcut testler ve kullanıcı alışkanlığı.
- Kertik metninde kenar sırası her zaman (boy kenarı, en kenarı). Yan parça için spec'teki "arka üst köşeden 168 × 108" yerine "üst arka köşeden 168 × 108" yazılır; ölçüler de aynı sırada (boy yönü × en yönü).
- Görünüşler "röntgen" tarzında: bütün parçaların çizgileri görünür, dolgular yarı saydam. Kapalı bir kutuda içerideki kertik başka türlü görünmez.

## Review Focus
1. **Eski proje/dosya** (notches/extraParts alanı yok): aynen açılmalı, aynı parçaları vermeli → `io.test` "eski dosya" testi (Task 5) ve değişmeyen `box.test` (Task 3).
2. **Kertiğe tam değen ama kesmeyen raf** (raf üst yüzü = kertik alt yüzü): sıfır genişlikte kertik üretmemeli → `intersectBox` sınır testi (Task 2) ve `notches.test` "değen raf" (Task 4).
3. **Kuşaklı alt dolapta üstte boydan boya kiriş:** arka kuşak tamamen kertiğin içinde kalırsa listeden düşmeli; eksi ölçülü parça çıkmamalı → `notches.test` (Task 4).
4. **Döndürülerek yerleşen kertikli parça:** kesim planı çiziminde tarama doğru köşede olmalı → `placementNotchRects` testi (Task 6).
5. **Boş/sıfır satırlı kesim listesi:** satır numaraları kaymamalı, hepsi geçersizse plan yerine "parça yok" mesajı → `cutList.test` (Task 1).

---

### Task 1: Kesim listesi — veri, hesap, kayıt

**Files:**
- Modify: `src/domain/types.ts`, `src/storage/db.ts`, `src/storage/repo.ts`
- Create: `src/domain/cutList.ts`
- Test: `src/domain/cutList.test.ts`, `src/storage/repo.test.ts` (ekle)

**Interfaces:**
- Produces (`types.ts`):
```ts
export interface CutListRow { id: string; name: string; length: number; width: number; qty: number; grainLocked: boolean }
export interface CutList { schemaVersion: 1; id: string; name: string; createdAt: number; updatedAt: number; material: Material; kerf: number; trim: number; rows: CutListRow[] }
```
- Produces (`cutList.ts`):
  - `newCutListRow(): CutListRow` (boş satır: length 0, width 0, qty 1)
  - `isValidRow(r: CutListRow): boolean` (length > 0, width > 0, qty tam sayı ≥ 1)
  - `cutListJob(list: CutList): { job: CutJob | null; legend: PartRow[] }`. Satır numarası = dizideki sıra + 1, geçersiz satırlar da numara tüketir. legend yalnız geçerli satırlar: `names` = `[r.name]` boş değilse yoksa `[]`. Hiç geçerli satır yoksa `job: null`.
- Produces (`repo.ts`): `listCutLists(): Promise<CutList[]>` (updatedAt ↓), `getCutList(id)`, `createCutList(name: string): Promise<CutList>` (malzeme = varsayılan ayarlardaki gövde malzemesinin kopyası; kerf, trim de oradan; tek boş satır), `updateCutList(id, fn: (l: CutList) => CutList)` (transaction, updatedAt artar), `deleteCutList(id)`.
- `db.ts`: `version(2).stores({ projects: 'id, updatedAt', meta: 'key', cutLists: 'id, updatedAt' })`, `cutLists!: Table<CutList, string>`.

- [ ] **Step 1: Failing tests**
  - `cutListJob`: satırlar [ok 720×560×2, boş 0×0, ok 400×300×1] → `job.input.pieces` 3 adet, etiketler `['1','1','3']`, legend `no` değerleri `[1,3]`.
  - Hepsi geçersiz → `job === null`, `legend` [].
  - Malzeme damarlı ve satır kilitli → piece `grainLocked: true`, `input.grained: true`; kerf/trim listeden.
  - Repo: `createCutList('Raf işi')` → malzeme adı 'Sunta Beyaz 18', `rows.length === 1`; `updateCutList` iki eşzamanlı güncellemeyi kaybetmez; liste updatedAt ↓; sil. Ayrıca DB sürüm 2'ye geçince var olan proje okunabilir (aynı `db` ile `createProject` + `getProject`).
- [ ] **Step 2:** `npx vitest run src/domain/cutList.test.ts src/storage/repo.test.ts` → FAIL.
- [ ] **Step 3:** Yaz.
- [ ] **Step 4:** Test → PASS, `npm test` hepsi yeşil.
- [ ] **Step 5:** Commit `feat: kesim listesi veri modeli ve kaydı`.

### Task 2: Kesim listesi sayfaları ve paylaşılan kesim planı görünümü

**Files:**
- Create: `src/ui/components/CutPlanView.tsx`, `src/ui/pages/CutListsPage.tsx`, `src/ui/pages/CutListEditorPage.tsx`
- Modify: `src/ui/pages/CutPlanPage.tsx` (MaterialPlan'ı buraya taşı), `src/ui/App.tsx`, `src/ui/components/Layout.tsx`

**Interfaces:**
- Produces: `CutPlanView({ jobs: CutJob[]; legend: PartRow[]; title?: string })`. useOptimizer'ı çalıştırır, "Hesaplanıyor…", toplam plaka notu, her malzeme için `MaterialPlan`. `CutPlanPage` bunu kullanır (davranış aynı).
- Rotalar: `#/kesim-listesi`, `#/kesim-listesi/:id`. Üst menüde "Kesim listesi" bağlantısı (Ayarlar'ın solunda).

- [ ] **Step 1:** `MaterialPlan`, `groupUnplaced` ve özet notu `CutPlanView.tsx`'e taşı; `CutPlanPage` yalnız proje satırlarını ve işleri hazırlayıp `CutPlanView`'ı çağırsın.
- [ ] **Step 2:** `CutListsPage`: "Yeni liste" (ad alanı + düğme → editöre git), liste (ad, geçerli parça sayısı, tarih), silme onaylı, boşken açıklayıcı mesaj.
- [ ] **Step 3:** `CutListEditorPage`:
  - liste adı;
  - malzeme bölümü (ad, kalınlık, plaka boyu, plaka eni, damarlı, testere kalınlığı, kenar tıraşı + "Kayıtlı malzemeden al" seçimi, varsayılan ayarlardaki malzemeler);
  - satır tablosu: No, Ad, Boy, En, Adet, Damar, Sil;
  - "Parça ekle": yeni satır ekler ve yeni satırın Boy alanına odaklanır;
  - geçersiz satırda satır sonunda kırmızı "eksik ölçü";
  - altında `CutPlanView` (job null ise `.empty` "Kesilecek parça yok. Ölçüleri girin.");
  - "Yazdır".
  - Bütün yazmalar `updateCutList` ile fonksiyonel güncelleme.
- [ ] **Step 4:** `npx tsc -b` temiz. Scratchpad'deki playwright-core ile elle doğrulama (375 px):
  - liste oluştur, 3 satır gir (biri boş), kesim planı görünür, satır 2 "eksik ölçü";
  - yenile, liste duruyor;
  - proje kesim planı hâlâ çalışıyor;
  - taşma yok, konsol hatası yok.
- [ ] **Step 5:** Commit `feat: projeden bağımsız kesim listesi sayfası`.

### Task 3: 3B kutu geometrisi ve panel kesme

**Files:**
- Create: `src/domain/geometry/box3.ts`, `src/domain/geometry/panel.ts`
- Test: `src/domain/geometry/box3.test.ts`, `src/domain/geometry/panel.test.ts`

**Interfaces:**
- Produces (`box3.ts`):
```ts
export type Axis = 'x' | 'y' | 'z'
export interface Box3 { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
export const EPS = 1e-6
export function range(b: Box3, a: Axis): [number, number]
export function intersectBox(a: Box3, b: Box3): Box3 | null // üç eksende de > EPS örtüşme yoksa null
```
- Produces (`panel.ts`):
```ts
/** u = boy ekseni, v = en ekseni, parçanın dış kutusuna göre mutlak (dolap koordinatı) */
export interface Rect2 { u0: number; u1: number; v0: number; v1: number }
export interface PanelPiece { rect: Rect2; notches: Rect2[]; split?: number }
export function applyCut(pieces: PanelPiece[], cut: Rect2): PanelPiece[]
export function rectMinus(r: Rect2, holes: Rect2[]): Rect2[] // giyotin olmayan ama örtüşmeyen ≤ 4·n dikdörtgen
export function notchText(piece: Rect2, notch: Rect2, uAxis: Axis, vAxis: Axis): string
```
`applyCut`, her parça için spec'teki tabloyu uygular:
- kesişim yok → aynen;
- tamamını kaplıyor → düşer;
- bir eksende boydan boya ve bir kenara yaslı → o yönde kısalır;
- bir eksende boydan boya ve ortada → ikiye bölünür, `split` 1 ve 2;
- diğer → kesişim `notches`'a eklenir.

Kesişimin sıfır alanlı olması (EPS) "kesişim yok" sayılır.

`notchText` kenar adları: x `['sol','sağ']`, y `['alt','üst']`, z `['ön','arka']`; ayrılma ekleri: soldan, sağdan, alttan, üstten, önden, arkadan. Ölçüler `formatMm`.

- [ ] **Step 1: Failing tests**
  - `intersectBox`: yalnız yüzü değen iki kutu → null; örtüşen → doğru kutu.
  - `applyCut` (panel u 0..564, v 0..320):
    - kesik u 464..564 v 212..320 → 1 parça, notches = [o dikdörtgen];
    - u 0..564 v 212..320 → rect v 0..212 (kısalır), notches [];
    - u 200..300 v 0..320 → 2 parça (u 0..200 ve 300..564), `split` 1, 2;
    - u −10..600 v −10..400 → [];
    - u 0..564 v 320..330 (yalnız değiyor) → aynen.
  - `notchText`:
    - `notchText({u0:0,u1:564,v0:0,v1:320}, {u0:464,u1:564,v0:212,v1:320}, 'x','z')` → `'sağ arka köşeden 100 × 108 kertik'`
    - yan için (`'y','z'`, rect 0..700 × 0..320, notch 532..700 × 212..320) → `'üst arka köşeden 168 × 108 kertik'`
    - tek kenar: (x,z) rect 0..564×0..320, notch 200..300 × 212..320 → `'arka kenardan, soldan 200 mm içeride, 100 × 108 kertik'`
  - `rectMinus`: sonuç alanları toplamı = rect alanı − delik alanı; parçalar örtüşmez.
- [ ] **Step 2:** FAIL → **Step 3:** yaz → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: 3B kutu ve panel kesme geometrisi`.

### Task 4: Modül geometrisi (gövde kutuları + kertikler) ve doğrulama

**Files:**
- Create: `src/domain/modules/geometry.ts`, `src/domain/modules/notches.ts`
- Modify: `src/domain/modules/box.ts` (`carcassParts` geometriden türetilir), `src/domain/types.ts`, `src/domain/generate.ts`, `src/domain/modules/presets.ts`
- Test: `src/domain/modules/notches.test.ts`, `src/domain/generate.test.ts` (ekle); `box.test.ts` **değişmeden** geçmeli

**Interfaces:**
- Produces (`types.ts`):
```ts
export interface Notch { id: string; x: number; width: number; y: number; height: number; depth: number }
export interface PartNotch { u0: number; u1: number; v0: number; v1: number; text: string } // parçaya göre (0 = boy/en başlangıcı)
// CabinetModule: notches?: Notch[]
// Part: notches?: PartNotch[]; note?: string
```
- Produces (`geometry.ts`):
```ts
export interface SolidPart { name: string; qualifier?: string; materialId: string; box: Box3; uAxis: Axis; vAxis: Axis }
export interface GeoPart { solid: SolidPart; pieces: PanelPiece[] }
export interface ModuleGeometry { parts: GeoPart[]; voids: Box3[] } // voids = kertik kutuları N
export function buildModuleGeometry(m: CabinetModule, s: Settings): ModuleGeometry
export function partsFromGeometry(m: CabinetModule, geo: ModuleGeometry, s: Settings): Part[]
export function pieceBoxes(gp: GeoPart): Box3[][] // her parça için rectMinus ile kutular (çizim)
```
- Produces (`notches.ts`): `notchBoxes(m, s, n: Notch): { N: Box3; E: Box3; shell: SolidPart[] }`, `validateNotches(m, s): string[]`, `NOTCH_PRESETS: { key: 'colRight'|'colLeft'|'beamTop'|'pipeBottom'; label: string; make(m: CabinetModule, s: Settings): Notch }[]` (etiketler: "Sağ arka köşede kolon", "Sol arka köşede kolon", "Üstte kiriş", "Altta boru"; ölçü 100, derinlik 100, boydan boya / köşeye yaslı).

Gövde kutuları (Aşama 1 formüllerinin kutu karşılığı):

| Parça | x | y | z | eksenler |
|---|---|---|---|---|
| Yan | [0,T] / [W−T,W] | sidesFull [0,Hc], değilse [T·hasBottom, Hc−T·hasTop] | [0,D] | uAxis y, vAxis z; qualifier sol/sağ |
| Taban / Tavan | sidesFull [T,W−T], değilse [0,W] | [0,T] / [Hc−T,Hc] | [0,D] | x, z |
| Kuşak | [T,W−T] | [Hc−T,Hc] | [0,railWidth] / [D−railWidth,D] | x, z; ön/arka |
| Orta dikme | bölme aralarında | [iç alt, iç üst] | [0,D] | y, z |
| Raf | bölme x0 + yanBoşluk/2 … bölme x1 − yanBoşluk/2 | merkez = iç alt + iç yükseklik·r/(n+1), kalınlık T | [shelfFrontSetback, D] | x, z |
| Arkalık | [a, W−a] | [a, Hc−a] | [D, D+tb] | y, x |

Raf qualifier: dikme yoksa `alttan r`, varsa `bölme c, alttan r`.

Kertik uygulama sırası:
1. Her kertik için N (gövde dış kutusu `[0,W]×[0,Hc]×[0,D]`'ye kırpılır) ve E hesaplanır.
2. Gövde parçaları (arkalık hariç) her E ile `applyCut`'lanır.
3. Arkalık, `{x:[N.x0,N.x1], y:[N.y0,N.y1]}` ile kesilir.
4. Kabuk parçaları eklenir (kesilmez). Kabukların qualifier'ı yüz (`sol`/`sağ`/`alt`/`üst`), birden çok kertikte `kertik k, …`.

`partsFromGeometry`:
- her parça parçası → `Part`; length/width = rect boyutları, notches parçaya göre + `notchText`.
- (name, materialId, length, width, notch imzası) aynı olanlar `qty` ile birleşir.
- Aynı ad birden çok grupta kalırsa ad `"Yan (sağ)"` gibi qualifier'larla yazılır; `split` varsa sona `(1)`/`(2)`.

`validateModule` sırası: mevcut kontroller → kertik kontrolleri → parça ölçü kontrolü.
- **Kertik ölçüsü hatası:** bir ölçü ≤ 0 ya da depth ≥ D.
- **Taşma hatası:** x < 0, x + width > W, y < 0 ya da y + height > Hc.
- **Değme hatası:** iki kertiğin E kutuları kesişiyor.

- [ ] **Step 1: Failing tests** (`notches.test.ts`, `DEFAULT_SETTINGS`; yardımcı `part(parts, name)`):
  - **Örnek 1** (kitchenWall 600×700×320, notch x 500 w 100 y 0 h 700 d 100):
    - `Yan (sağ)` 700×212 notch yok, `Yan (sol)` 700×320;
    - `Taban`, `Tavan` 564×320 notch metni `'sağ arka köşeden 100 × 108 kertik'`;
    - `Raf` 563×300, qty 2, notch `'sağ arka köşeden 99,5 × 108 kertik'`;
    - `Kertik kapama (dikey)` 700×100;
    - `Kertik arkalığı` 696×114 (arkalık malzemesi);
    - `Arkalık` 696×498.
  - **Örnek 2** (aynı dolap, notch x 0 w 600 y 550 h 150 d 100):
    - `Yan` 700×320 qty 2 notch `'üst arka köşeden 168 × 108 kertik'`;
    - `Tavan` 564×212;
    - `Kertik kapama (yatay)` 600×100;
    - `Kertik arkalığı` 164×596;
    - `Arkalık` 548×596.
  - **Değen raf** (Review Focus 2): üst dolap 600×700×320, `shelves: 1` → raf y ∈ [341, 359]. Kertik x 500 w 100 d 100, y 377 h 323: E'nin alt yüzü (yatay kapama altı) 377 − 18 = 359, rafın üst yüzüne tam değer → raf notch'suz 563×300. y 376 ile (1 mm keser) → raf kertikli.
  - **Kuşaklı alt dolap + kiriş** (Review Focus 3): kitchenBase 600×820×560, notch x 0 w 600 y 620 h 100 d 150 → `Kuşak` qty 1 (arka kuşak düşer), hiçbir parçada ölçü ≤ 0, `validateModule` [].
  - **Doğrulama:** depth 320 → `'Kertik ölçüleri sıfırdan büyük, derinlik dolap derinliğinden küçük olmalı'`; x 550 w 100 → `'Kertik dolabın dışına taşıyor'`; iki komşu kolon (x 400 w 100 ve x 500 w 100) → `'Kertikler birbirine değmemeli'`.
  - **NOTCH_PRESETS:** colRight üst dolapta x = 500, y = 0, height = 700.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Yaz. `carcassParts(m, s)` = `partsFromGeometry(m, buildModuleGeometry(m, s), s)`; dönüş sırası Aşama 1 ile aynı ad sırası (Yan, Taban, Tavan, Kuşak, Orta dikme, Raf, Arkalık, kabuklar).
- [ ] **Step 4:** `npm test` → yeni testler ve **değişmeyen** `box.test.ts`, `doors.test.ts`, `generate.test.ts` geçer.
- [ ] **Step 5:** Commit `feat: kertikli modül geometrisi`.

### Task 5: Ek parçalar, not, liste birleştirme ve dosya doğrulaması

**Files:**
- Modify: `src/domain/types.ts`, `src/domain/generate.ts`, `src/domain/aggregate.ts`, `src/optimizer/types.ts`, `src/storage/io.ts`
- Test: `src/domain/generate.test.ts`, `src/domain/aggregate.test.ts`, `src/storage/io.test.ts` (ekle)

**Interfaces:**
- Produces:
  - `ExtraPart { id: string; name: string; length: number; width: number; qty: number; materialId: string; note: string }`, `CabinetModule.extraParts?: ExtraPart[]`.
  - `PartRow` + `notches: PartNotch[]; notes: string[]`.
  - `Piece.notches?: { u0: number; u1: number; v0: number; v1: number }[]` (parçaya göre, boy/en).
- `generateModuleParts`: ek parçaları (`grainLocked` = malzemesi damarlı, `note` boş değilse) ekler, qty × modül adedi. Geçersiz ek parçada `'Ek parça ölçüleri ve adedi sıfırdan büyük olmalı'`.
- `aggregateParts`: birleştirme anahtarına notch imzası (`u0,u1,v0,v1` yuvarlanmış) girer. Kertikli kilitsiz parça normalize edilirken notch koordinatları da çevrilir. `notes` tekrarsız.
- `buildCutJobs`: `Piece.notches` = row.notches koordinatları.
- `parseProjectFile`: `notches` ve `extraParts` yoksa kabul. Varsa her elemanı doğrula (sayılar sonlu, `materialId` malzemelerde var, metinler string); değilse `'Proje dosyası bozuk'`.

- [ ] **Step 1: Failing tests**
  - Ek parça `{ name: 'Baza', 560×100, qty 2, govde, note: 'arka baza' }`, modül adedi 3 → Part qty 6, note 'arka baza'.
  - Ek parça length 0 → hata mesajı.
  - Aggregate: aynı ölçü kertikli ve kertiksiz iki parça → 2 satır; kertikli kilitsiz 320×564 normalize → 564×320 ve notch u/v yer değiştirir.
  - `buildCutJobs`: kertikli satırın piece'lerinde notches var.
  - io:
    - Review Focus 1: `notches`/`extraParts` alanı olmayan eski dosya → ok ve `generateProjectParts` sonucu dışa aktarılan projeyle aynı;
    - `extraParts: [{...materialId:'yok'}]` → `'Proje dosyası bozuk'`;
    - `notches: [{x:'a'}]` → bozuk.
- [ ] **Step 2:** FAIL → **Step 3:** yaz → **Step 4:** PASS, `npm test` yeşil.
- [ ] **Step 5:** Commit `feat: ek parça, not ve kertikli parça listesi`.

### Task 6: Görünüşler ve kesim planında kertik taraması (saf fonksiyonlar)

**Files:**
- Create: `src/domain/views.ts`, `src/optimizer/notchDraw.ts`
- Test: `src/domain/views.test.ts`, `src/optimizer/notchDraw.test.ts`

**Interfaces:**
- Produces (`views.ts`):
```ts
export type ViewName = 'front' | 'side' | 'top' | 'bottom'
export const VIEW_LABELS: Record<ViewName, string> // Önden, Yandan (soldan), Üstten, Alttan
export interface ViewRect { x: number; y: number; w: number; h: number; kind: 'part' | 'void'; label: string } // SVG koordinatı, y aşağı
export function projectView(geo: ModuleGeometry, m: CabinetModule, s: Settings, view: ViewName): ViewRect[] // uzaktan yakına sıralı
```
Eşleme (X, Y = ekran):
- front: X = x, Y = Hc − y1; uzaklık z0 (büyük önce).
- side (soldan bakış): X = z (ön solda), Y = Hc − y1; uzaklık x0 (büyük önce).
- top: X = x, Y = (D + tb) − z1 (arka yukarıda); uzaklık y1 (küçük önce).
- bottom: X = x, Y = (D + tb) − z1; uzaklık y0 (büyük önce).

`label` = parça listesindeki ad + `formatMm` ölçü ("Raf (alttan 1) 563 × 300"). voids (N) `kind: 'void'`, en sonda.
- Produces (`notchDraw.ts`): `placementNotchRects(p: Placement, piece: Piece): Rect[]` (plaka koordinatında). rotated değilse x = p.x + u, y = p.y + v; rotated ise x = p.x + v, y = p.y + u.

- [ ] **Step 1: Failing tests**
  - front, custom 600×800×400: `label` 'Yan' ile başlayan iki rect, x 0 ve 582, w 18, h 800; ilk eleman arkalık (en uzak).
  - side, Örnek 2 geometrisi: bir `void` rect, X 220, Y 0, w 100, h 150.
  - top, Örnek 1: void X 500, w 100.
  - `placementNotchRects`: piece 564×320 notch u 464..564 v 212..320; rotated=false, p.x=10, p.y=10 → {x:474, y:222, w:100, h:108}; rotated=true → {x:222, y:474, w:108, h:100}.
- [ ] **Step 2:** FAIL → **Step 3:** yaz → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: dört yönden görünüş izdüşümü ve kertik çizimi`.

### Task 7: Arayüz — görünüşler, kertik ve ek parça düzenleme, listelerde kertik

**Files:**
- Create: `src/ui/components/CabinetViews.tsx`
- Modify: `src/ui/pages/ModuleEditorPage.tsx` (CabinetPreview yerine CabinetViews), `src/ui/components/SheetSvg.tsx`, `src/ui/pages/PartsPage.tsx`, `src/ui/components/CutPlanView.tsx`, `src/ui/styles.css`
- Delete: `src/ui/components/CabinetPreview.tsx`

**Interfaces:**
- `CabinetViews({ module, settings })`:
  - sekmeler `VIEW_LABELS`, seçili görünüş `localStorage` (try/catch);
  - SVG'de part rect'ler `var(--wood)` dolgu opaklık 0.35 + `var(--wood-edge)` çizgi, void'ler taralı;
  - front'ta kapaklar kesik çizgi (Aşama 1'deki gibi);
  - kenarlarda dış ölçüler;
  - rect'e dokununca (`onClick`, klavye için `tabIndex=0` + Enter) altında `label` gösterilir.
  - Geometri geçersizse (validateModule hata) çizim yerine hiçbir şey.

- [ ] **Step 1:** ModuleEditorPage'e iki bölüm ekle:
  - **"Kertikler (kolon, kiriş)":** `NOTCH_PRESETS` düğmeleri + her kertik için NumberInput'lar (Soldan, En, Gövde altından (ayak hariç), Yükseklik, Derinlik) ve Sil.
  - **"Ek parçalar":** satırlar Ad, Boy, En, Adet, Malzeme (Select), Not, Sil + "Ek parça ekle".
  - Yazmalar `updateModule` ile.
- [ ] **Step 2:** PartsPage ve kesim planı numara açıklamasında: kertik metinleri ve notlar `names`'in altında `.muted` satırlar. Kertikli satırda "Kertikli" etiketi (`.badge` değil, düz metin).
- [ ] **Step 3:** SheetSvg: `placementNotchRects` ile kertikler taralı (artıklarla aynı desen, kesik kenar).
- [ ] **Step 4:** `npx tsc -b` temiz, `npm test` yeşil. Playwright ile elle doğrulama (375 px ve 1280 px), ekran görüntüleri okunur:
  - üst dolaba "Sağ arka köşede kolon" ekle → tablo Örnek 1 ile aynı;
  - Üstten görünüşte kolon boşluğu sağ arkada, Yandan görünüşte kertik yok (sol yan önde), parçaya dokununca etiket;
  - kiriş ön ayarıyla Yandan görünüşte üst arka boşluk;
  - ek parça ekle, parça listesinde notuyla görünür;
  - kesim planında kertikli parça taralı;
  - taşma yok, konsol hatası yok.
- [ ] **Step 5:** Commit `feat: görünüşler, kertik ve ek parça düzenleme`.

### Task 8: Yayın

- [ ] **Step 1:** `npm test`, `npm run build` yeşil. `main`'e birleştirildikten sonra `git push` (kullanıcı onayıyla), `gh run watch` → başarılı.
- [ ] **Step 2:** Canlı adreste playwright ile: kesim listesi oluştur ve plan gör; üst dolaba kolon ekle, Üstten görünüş çiziliyor; konsol hatası yok.
