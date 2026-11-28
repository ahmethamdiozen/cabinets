# Dolap Hesap — Aşama 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dolap modüllerinden parça/kapak listesi, plaka sayısı ve daire testereye uygun (giyotin) kesim planı çıkaran, GitHub Pages'ta çalışan, çevrimdışı Türkçe PWA.

**Architecture:** Saf TypeScript çekirdek (`src/domain`, `src/optimizer`) tüm hesapları yapar ve Vitest ile test edilir. React arayüzü (`src/ui`) bu fonksiyonları çağırır; projeler IndexedDB'de (Dexie) tutulur; optimizasyon Web Worker'da koşar. Sunucu yok.

**Tech Stack:** Vite, React 18, TypeScript, react-router-dom (HashRouter), Dexie + dexie-react-hooks, vite-plugin-pwa, Vitest (+ fake-indexeddb).

**Spec:** `docs/superpowers/specs/2026-11-28-dolap-hesap-design.md`

## Global Constraints

- Birim her yerde **mm**; ekranda ondalık ayırıcı **virgül** ("277,5"). Hesaplanan ölçüler 0,1 mm'ye yuvarlanır.
- Arayüz metinleri **Türkçe**; dokunma hedefleri ≥ 44 px; 375 px genişlikte yatay kaydırma yok.
- Sunucu yok, harici API yok; her şey tarayıcıda. GitHub Pages alt yolunda çalışmalı (`base` = `process.env.BASE_PATH ?? '/'`), yönlendirme `HashRouter`.
- Kesim planı **giyotin** olmalı (her kesim bulunduğu parçayı uçtan uca böler).
- Varsayılanlar (ayarlardan değişir): gövde T=18, kapak boşluğu 3, kapaklar arası 3, arkalık geri payı 2, raf ön geri 20, raf yan boşluk toplam 1, kuşak eni 100, çift kapak eşiği 600 (W > 600 → 2 kapak), testere 3,2, plaka kenar tıraşı 10, plaka 2800×2100.
- Ekstra bağımlılık eklenmez (Zustand, CSS framework, PDF kütüphanesi yok). Yazdırma = `@media print` + `window.print()`.

### Spec'ten bilinçli sapmalar (benim kararlarım, kullanıcıya bildirilecek)
- **Zustand yok:** Dexie `useLiveQuery` durumu yönetmeye yetiyor.
- **Modül tipleri tek genel gövde + ön ayar:** `box.ts` + `presets.ts` (5 ayrı dosya yerine). Tipler yalnızca varsayılanları değiştiriyor.
- **Arkalık arkadan çakıldığı için** raf derinliği = D − ön geri, dikme derinliği = D (arkalık kalınlığı düşülmez; D = yan derinliği).
- **Modül yüksekliği ayakları da içerir:** gövde yüksekliği Hc = H − ayak yüksekliği. Doğrulama örneği buna göre 600×**820**×560, ayak 100 → yan 720.
- Sürgülü varsayılanları: bindirme 30, kapak boy düşümü 40.

## Review Focus

1. **Virgüllü veya boş sayı girişi** ("3,2", "", "abc"): sayı doğru okunmalı, boş/geçersiz giriş hesaba NaN sokmamalı → `parseMm` testleri (Task 2).
2. **Plakadan büyük parça** (örn. 2900 boyunda gardırop yanı, 2800 plaka): sessizce kaybolmamalı, "plakaya sığmıyor" uyarısıyla listelenmeli → `unplaced` testi (Task 6) + UI uyarısı (Task 11).
3. **Anlamsız modül ölçüleri** (W ≤ 2T, D = 0, negatif raf): sıfır/negatif parça üretilmemeli, Türkçe hata dönmeli → `validateModule` testleri (Task 4).
4. **Damarlı malzemede yalnızca döndürünce sığan parça:** döndürülmemeli, sebebi "damar yönü" olarak gösterilmeli → `reason: 'grain'` testi (Task 6).
5. **Bozuk/yabancı JSON içe aktarma:** veritabanı bozulmamalı, anlaşılır hata → `parseProjectFile` testleri (Task 8).

---

### Task 1: Proje iskeleti

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`, `src/smoke.test.ts`, `.gitignore`

**Interfaces:**
- Produces: `npm run dev | build | preview | test` komutları; `vite.config.ts` içinde `base: process.env.BASE_PATH ?? '/'`, Vitest `environment: 'node'`.

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts` ile kur (klasör boş değil: yalnızca `docs/` var, üzerine yazma onayı ver). `npm i react-router-dom dexie dexie-react-hooks` ve `npm i -D vitest fake-indexeddb vite-plugin-pwa`. Şablondaki demo dosyaları (`App.css`, `assets/`, sayaç) sil; `App.tsx` yalnızca "Dolap Hesap" başlığı göstersin. `package.json`'a `"test": "vitest run"` ekle.
- [ ] **Step 2:** `src/smoke.test.ts` → `expect(1 + 1).toBe(2)`. `npm test` → PASS. `npm run build` → hatasız.
- [ ] **Step 3:** Commit: `chore: Vite + React + TS iskeleti`.

### Task 2: Tipler, varsayılan ayarlar, sayı yardımcıları

**Files:**
- Create: `src/domain/types.ts`, `src/domain/settings.ts`, `src/domain/number.ts`
- Test: `src/domain/number.test.ts`

**Interfaces:**
- Produces (`types.ts`):
```ts
export type JoinType = 'sidesFull' | 'topBottomFull';          // yanlar boydan | taban/tavan boydan
export type ModuleKind = 'kitchenBase' | 'kitchenWall' | 'tall' | 'wardrobe' | 'custom';
export type EdgeOverlay = 'full' | 'half' | 'inset';
export type DoorKind = 'none' | 'fullOverlay' | 'halfOverlay' | 'inset' | 'sliding';
export interface DoorConfig { kind: DoorKind; count?: number; left?: EdgeOverlay; right?: EdgeOverlay } // count undefined = otomatik
export interface Material { id: string; name: string; thickness: number; sheetLength: number; sheetWidth: number; grained: boolean }
export interface Settings {
  materials: Material[]; carcassMaterialId: string; doorMaterialId: string; backMaterialId: string;
  doorGap: number; doorMidGap: number; backInset: number; shelfFrontSetback: number; shelfSideClearance: number;
  railWidth: number; doubleDoorThreshold: number; slidingOverlap: number; slidingHeightDeduction: number;
  kerf: number; sheetTrim: number;
}
export interface CabinetModule {
  id: string; name: string; kind: ModuleKind; width: number; height: number; depth: number; quantity: number;
  join: JoinType; shelves: number; dividers: number; plinthHeight: number;
  hasTop: boolean; hasBottom: boolean; topRails: boolean; door: DoorConfig;
}
// length = damar yönündeki ölçü (dikey parçalarda boy, yatay parçalarda en)
export interface Part { moduleId: string; moduleName: string; name: string; length: number; width: number; qty: number; materialId: string; grainLocked: boolean }
export interface Project { schemaVersion: 1; id: string; name: string; customer: string; notes: string; createdAt: number; updatedAt: number; settings: Settings; modules: CabinetModule[] }
```
- Produces (`settings.ts`): `DEFAULT_SETTINGS: Settings`, `getMaterial(s: Settings, id: string): Material` (bulunamazsa hata fırlatır). Malzemeler: `govde` "Sunta Beyaz 18" (18, 2800×2100, damarsız), `kapak` "MDF Lake 18" (18, 2800×2100, damarsız), `arkalik` "MDF Arkalık 8" (8, 2800×2100, damarsız). Sayısal değerler Global Constraints'teki gibi.
- Produces (`number.ts`): `parseMm(input: string): number | null`, `formatMm(n: number): string`, `round1(n: number): number`.

- [ ] **Step 1: Failing tests** — `number.test.ts`:
```ts
expect(parseMm('600')).toBe(600); expect(parseMm(' 3,2 ')).toBe(3.2); expect(parseMm('3.2')).toBe(3.2);
expect(parseMm('')).toBeNull(); expect(parseMm('abc')).toBeNull(); expect(parseMm('-5')).toBeNull(); expect(parseMm('1,2,3')).toBeNull();
expect(formatMm(277.5)).toBe('277,5'); expect(formatMm(600)).toBe('600');
expect(round1(298.4999)).toBe(298.5); expect(round1(0.1 + 0.2)).toBe(0.3);
```
- [ ] **Step 2:** `npx vitest run src/domain/number.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** Üç dosyayı yaz.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit: `feat: domain tipleri, varsayılan ayarlar, mm ayrıştırma`.

### Task 3: Gövde parçaları ve modül ön ayarları

**Files:**
- Create: `src/domain/modules/presets.ts`, `src/domain/modules/box.ts`
- Test: `src/domain/modules/box.test.ts`

**Interfaces:**
- Consumes: Task 2 tipleri, `DEFAULT_SETTINGS`, `getMaterial`, `round1`.
- Produces: `createModule(kind: ModuleKind, n?: number): CabinetModule` (id = `crypto.randomUUID()`, ad = "Alt dolap 1" gibi), `MODULE_KIND_LABELS: Record<ModuleKind, string>`, `carcassParts(m: CabinetModule, s: Settings): Part[]` (kapaklar hariç; `qty` tek modül içindir, `m.quantity` ile çarpılmaz).

Ön ayarlar (W×H×D, ayak, tavan, kuşak, raf, dikme, kapak):
| kind | Etiket | Ölçü | ayak | hasTop | topRails | raf | dikme | kapak |
|---|---|---|---|---|---|---|---|---|
| kitchenBase | Alt dolap | 600×820×560 | 100 | false | true | 1 | 0 | fullOverlay |
| kitchenWall | Üst dolap | 600×700×320 | 0 | true | false | 2 | 0 | fullOverlay |
| tall | Boy dolabı | 600×2100×560 | 100 | true | false | 4 | 0 | fullOverlay |
| wardrobe | Gardırop | 1200×2400×580 | 0 | true | false | 3 | 1 | sliding, count 2 |
| custom | Serbest kutu | 600×800×400 | 0 | true | false | 1 | 0 | none |
Hepsinde `join: 'sidesFull'`, `hasBottom: true`, `quantity: 1`.

Kurallar (T = gövde malzemesi kalınlığı, Hc = H − plinthHeight, yatay tam panel sayısı nH = hasTop + hasBottom):
- Yan ×2: `sidesFull` → Hc × D; `topBottomFull` → (Hc − nH·T) × D. length = boy.
- Taban / Tavan (ayrı isimlerle): `sidesFull` → (W − 2T) × D; `topBottomFull` → W × D. length = en.
- Kuşak ×2 (topRails): (W − 2T) × railWidth.
- İç yükseklik Hi = Hc − nH·T; iç en Wi = W − 2T. (Kuşaklı modülde Hi = Hc − T.)
- Orta dikme ×dividers: Hi × D.
- Raf: en = (Wi − dividers·T)/(dividers + 1) − shelfSideClearance; derinlik = D − shelfFrontSetback; adet = shelves·(dividers + 1).
- Arkalık ×1 (arkalık malzemesi): (Hc − 2·backInset) × (W − 2·backInset), length = boy.
- `grainLocked` = parçanın malzemesi `grained`.

- [ ] **Step 1: Failing tests** — `box.test.ts`, her test `DEFAULT_SETTINGS` ile; yardımcı `find(parts, name)`:
  - `alt dolap, yanlar boydan`: 600×820×560 → Yan 720×560 ×2, Taban 564×560 ×1, Kuşak 564×100 ×2, Raf 563×540 ×1, Arkalık 716×596 ×1 (`materialId: 'arkalik'`), Tavan yok.
  - `alt dolap, taban boydan`: Taban 600×560, Yan 702×560 ×2, Kuşak 564×100 ×2.
  - `üst dolap, yanlar boydan` 800×700×320 → Yan 700×320 ×2, Taban 764×320, Tavan 764×320, Raf 763×300 ×2, Arkalık 696×796.
  - `üst dolap, taban boydan` → Taban/Tavan 800×320, Yan 664×320.
  - `gardırop dikmeli` 1200×2400×580 → Orta dikme 2364×580 ×1, Raf 572×560 ×6.
  - `damarlı gövde malzemesi` → bütün gövde parçaları `grainLocked: true`, arkalık `false`.
- [ ] **Step 2:** Test → FAIL.
- [ ] **Step 3:** `presets.ts` ve `box.ts` yaz; tüm ölçüler `round1`'den geçer.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit: `feat: gövde parça üretimi ve modül ön ayarları`.

### Task 4: Kapaklar, modül doğrulama ve proje parçaları

**Files:**
- Create: `src/domain/doors.ts`, `src/domain/generate.ts`
- Test: `src/domain/doors.test.ts`, `src/domain/generate.test.ts`

**Interfaces:**
- Consumes: Task 3 `carcassParts`.
- Produces:
  - `doorParts(m: CabinetModule, s: Settings): Part[]` (kapak malzemesi; `name: 'Kapak'`; length = boy)
  - `resolveDoorCount(m: CabinetModule, s: Settings): number`
  - `validateModule(m: CabinetModule, s: Settings): string[]`
  - `generateModuleParts(m, s): { parts: Part[]; errors: string[] }` (`qty` × `m.quantity`; hata varsa `parts: []`)
  - `generateProjectParts(p: Project): { parts: Part[]; errors: { moduleId: string; moduleName: string; message: string }[] }`

Kapak kuralları (b = doorGap, g = doorMidGap, n = kapak sayısı):
- Kenar düşümü (dış ölçüden): `full` → b/2; `half` → T/2 + b/2; `inset` → T + b.
- Varsayılan kenarlar: fullOverlay → sol/sağ/üst/alt `full`; halfOverlay → sol/sağ `half`, üst/alt `full`; inset → hepsi `inset`. `door.left`/`door.right` sol/sağ kenarı ezer.
- Kapak eni = (W − düşümSol − düşümSağ − (n−1)·g)/n; boyu = Hc − düşümÜst − düşümAlt.
- Otomatik sayı: `W > doubleDoorThreshold` → 2, değilse 1; sürgülüde varsayılan 2.
- Sürgülü: Wi = W − 2T, Hi = Hc − 2T; en = (Wi + (n−1)·slidingOverlap)/n, boy = Hi − slidingHeightDeduction.
- `none` → [].

`validateModule` hataları (Türkçe, aynen):
- W, H veya D ≤ 0 → `"En, boy ve derinlik sıfırdan büyük olmalı"`
- W ≤ 2T → `"En, iki yan kalınlığından büyük olmalı"`
- Hc ≤ nH·T → `"Boy, ayak ve taban/tavan kalınlığından büyük olmalı"`
- shelves < 0, dividers < 0, quantity < 1 veya tam sayı değil → `"Raf, dikme ve adet sıfır veya pozitif tam sayı olmalı (adet en az 1)"`
- Üretilen herhangi bir parçada ölçü ≤ 0 → `"Bu ölçülerle <parça adı> ölçüsü sıfır veya eksi çıkıyor"`

- [ ] **Step 1: Failing tests** — `doors.test.ts` (Hc = H, ayak 0 olan custom modülle; boyutlar boy × en):
  - fullOverlay 600×720 → 1 kapak 717×597
  - fullOverlay 800×700 otomatik → 2 adet 697×397
  - eşik: W=600 → 1, W=601 → 2
  - halfOverlay 600×720 → 717×579
  - inset 600×720 → 678×558; inset çift 600×720 count 2 → 678×277,5
  - fullOverlay, `right: 'half'` 600×720 → en 588
  - sürgülü 1800×2400 count 2 → 2 adet 2324×897
  - alt dolap 600×820 ayak 100 → 717×597
- `generate.test.ts`:
  - `quantity: 3` olan alt dolapta Yan qty 6
  - W=30 → errors `"En, iki yan kalınlığından büyük olmalı"` içerir, parts []
  - D=0 → ilk hata mesajı; shelves = −1 → raf/dikme mesajı
  - dikme 10 ile W=200 → raf eni ≤ 0 → `"Bu ölçülerle Raf ölçüsü sıfır veya eksi çıkıyor"`
  - `generateProjectParts`: biri bozuk iki modül → bozuk modülün hatası `moduleName` ile gelir, sağlam modülün parçaları yine döner
- [ ] **Step 2:** Test → FAIL.
- [ ] **Step 3:** `doors.ts` ve `generate.ts` yaz.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit: `feat: kapak ölçüleri, modül doğrulama, proje parça listesi`.

### Task 5: Parça birleştirme ve malzeme başına kesim işleri

**Files:**
- Create: `src/domain/aggregate.ts`, `src/optimizer/types.ts`
- Test: `src/domain/aggregate.test.ts`

**Interfaces:**
- Produces (`optimizer/types.ts`):
```ts
export interface Piece { id: string; label: string; length: number; width: number; grainLocked: boolean }
export interface OptimizeInput { sheetLength: number; sheetWidth: number; grained: boolean; kerf: number; trim: number; pieces: Piece[] }
export type Direction = 'along' | 'across';                 // boyuna | enine (ilk kesimler uzun kenara paralel | dik)
export interface Strategy { direction: Direction; sort: 'longSide' | 'area' | 'shortSide'; fit: 'first' | 'best'; stripOrient: 'min' | 'max' }
export interface Rect { x: number; y: number; w: number; h: number }   // x = plaka uzunluğu yönü
export interface Placement extends Rect { pieceId: string; label: string; rotated: boolean } // rotated: piece.length y ekseninde
export interface ColumnLayout { rect: Rect; placements: Placement[] }
export interface StripLayout { rect: Rect; columns: ColumnLayout[] }
export interface SheetLayout { strips: StripLayout[]; offcuts: Rect[] }
export interface Unplaced { piece: Piece; reason: 'tooLarge' | 'grain' }
export interface Layout { strategy: Strategy; sheets: SheetLayout[]; unplaced: Unplaced[]; stats: { sheetCount: number; wastePct: number; cutCount: number; largestOffcutArea: number } }
export interface OptimizeResult { best: Layout; byDirection: Record<Direction, Layout> }
```
- Produces (`aggregate.ts`):
  - `interface PartRow { no: number; materialId: string; length: number; width: number; qty: number; grainLocked: boolean; names: string[] }` (`names` örn. `"Alt dolap 1 – Yan"`, tekrarsız)
  - `aggregateParts(parts: Part[]): PartRow[]`: materialId + length + width + grainLocked ile grupla. Kilitsizde length ≥ width olacak şekilde normalize et. Sırala: materialId alfabetik, sonra alan ↓. `no` 1'den başlar, malzemeler arasında artarak devam eder.
  - `interface CutJob { material: Material; input: OptimizeInput }`
  - `buildCutJobs(rows: PartRow[], s: Settings): CutJob[]`: malzeme başına bir iş. Her row `qty` kadar Piece'e açılır: `id = "<no>#<i>"`, `label = String(no)`.

- [ ] **Step 1: Failing tests**:
  - 564×560 (kilitsiz) ve 560×564 (kilitsiz) aynı satırda birleşir, qty toplanır
  - kilitli 720×560 ve kilitli 560×720 ayrı satır
  - farklı malzemeler ayrı satır; `no` sıralı ve benzersiz
  - `buildCutJobs`: alt dolap 600×820×560 → 3 iş (`arkalik`, `govde`, `kapak`); `govde` işinde 6 piece (Yan 2, Taban 1, Kuşak 2, Raf 1), `arkalik` 1, `kapak` 1; `kerf: 3.2, trim: 10, sheetLength: 2800, sheetWidth: 2100`
- [ ] **Step 2:** FAIL → **Step 3:** yaz → **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat: parça birleştirme ve kesim işleri`.

### Task 6: Giyotin şerit yerleşimi

**Files:**
- Create: `src/optimizer/guillotine.ts`
- Test: `src/optimizer/guillotine.test.ts`, `src/optimizer/testUtils.ts`

**Interfaces:**
- Consumes: Task 5 optimizer tipleri.
- Produces: `packStrips(input: OptimizeInput, strategy: Strategy): Layout`, `sheetPlacements(sheet: SheetLayout): Placement[]`.
- Test yardımcıları (`testUtils.ts`): `assertValidLayout(layout: Layout, input: OptimizeInput): void`, `isGuillotine(rects: Rect[], region: Rect, kerf: number): boolean`, `seededRandom(seed: number): () => number`.

Algoritma (3 aşamalı şerit):
- Kullanılabilir alan: `[trim, L − trim] × [trim, W − trim]`.
- `along`: şeritler x boyunca uzanır (şerit uzunluğu = kullanılabilir L), şerit yüksekliği y'de. `across`: tam tersi (şerit uzunluğu = kullanılabilir W).
- Parça yönleri: `grainLocked && input.grained` → yalnızca `length` x ekseninde. Değilse iki yön.
- Sırala (azalan): `longSide` = max(l,w), `area` = l·w, `shortSide` = min(l,w); eşitlikte diğer kenar ↓.
- Her parça için sırayla dene:
  1. **Var olan bir sütuna üst üste koy:** sütun eni ≥ parçanın şerit yönündeki ölçüsü ve kalan şerit yüksekliği ≥ parça + kerf.
  2. **Var olan bir şeride yeni sütun:** parça yüksekliği ≤ şerit yüksekliği, kalan şerit uzunluğu ≥ parça + kerf.
  3. **Yeni şerit** (açık plakalardan birinde kalan yükseklik yeterliyse): kilitsiz parçada `stripOrient: 'min'` → şerit yüksekliği kısa kenar, `'max'` → uzun kenar; seçilen yön sığmazsa diğeri.
  4. **Yeni plaka.**
- `fit: 'first'`: sırayla ilk uyan aday. `'best'`: aynı adım içindeki adaylardan kalan boşluğu en küçük olan.
- Hiçbir yönde boş plakaya sığmayan parça → `unplaced`: döndürünce sığacaksa ama kilitliyse `'grain'`, değilse `'tooLarge'`.
- `offcuts`: her şeridin sonundaki boşluk + son şeritten sonra kalan bant (kerf düşülmüş), ≥ 50 mm olanlar.
- `stats`: `wastePct = 1 − Σ parça alanı / (sheetCount · L · W)`; `largestOffcutArea` = son plakadaki en büyük offcut; `cutCount` = şerit sayısı + sütun sayısı + sütundaki parça sayısı + sütundan dar parçalar için 1 ek kesim.

- [ ] **Step 1: Failing tests**:
  - `11 adet 720×560, kilitsiz, 2800×2100, trim 10, kerf 3,2, {along, area, first, max}` → `sheetCount === 1`, `unplaced.length === 0` (2 şerit × 4 + 1 şerit × 3)
  - aynı girdi `{along, area, first, min}` → `sheetCount === 2` (strateji farkının gerçek olduğunu kanıtlar)
  - `damarlı plaka, kilitli 2500×300` → yerleşir, `rotated === false`, `w === 2500`
  - `kilitli 300×2500, plaka 2800×2100 damarlı` → `unplaced[0].reason === 'grain'` (Review Focus 4)
  - `2900×560 parça` → `unplaced[0].reason === 'tooLarge'`, diğer parçalar yine yerleşir (Review Focus 2)
  - `boş pieces` → `sheets: []`, `sheetCount: 0`, `wastePct: 0`
  - **rastgele değişmezler:** `seededRandom(1..50)`, 5–60 parça, kenarlar 50–1500, %30'u kilitli, iki plaka tipi (damarlı/damarsız), 24 stratejinin her biri için `assertValidLayout`: her parça bir kez yerleşmiş ya da unplaced; kullanılabilir alanın içinde; aralarında ≥ kerf boşluk (ε = 1e-6); kilitli parça damarlı plakada döndürülmemiş; `isGuillotine` true.
- [ ] **Step 2:** FAIL → **Step 3:** `guillotine.ts` + `testUtils.ts` yaz → **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat: giyotin şerit yerleşim algoritması`.

### Task 7: Strateji seçimi, kesim talimatları, worker

**Files:**
- Create: `src/optimizer/strategies.ts`, `src/optimizer/cutSequence.ts`, `src/optimizer/worker.ts`, `src/ui/hooks/useOptimizer.ts`
- Test: `src/optimizer/strategies.test.ts`, `src/optimizer/cutSequence.test.ts`

**Interfaces:**
- Consumes: `packStrips`.
- Produces:
  - `ALL_STRATEGIES: Strategy[]` (2 yön × 3 sıralama × 2 fit × 2 stripOrient = 24)
  - `compareLayouts(a: Layout, b: Layout): number` — sırayla: unplaced ↑, sheetCount ↑, largestOffcutArea ↓, cutCount ↑
  - `optimize(input: OptimizeInput): OptimizeResult` (`byDirection` = her yönün kendi içindeki en iyisi)
  - `cutSteps(sheet: SheetLayout, input: OptimizeInput, direction: Direction): string[]`
  - Worker mesajı: gelen `{ jobs: OptimizeInput[] }`, giden `{ results: OptimizeResult[] }`
  - `useOptimizer(jobs: OptimizeInput[] | null): { results: OptimizeResult[] | null; busy: boolean }` — `new Worker(new URL('../../optimizer/worker.ts', import.meta.url), { type: 'module' })`; `jobs` değişince eski hesap sonucu yok sayılır

Kesim talimatı metinleri (sayılar `formatMm` ile):
- `"Kenar tıraşı: dört kenardan 10 mm"` (trim > 0 ise)
- Şerit: along → `"Boyuna kes: <h> mm şerit (Şerit A)"`, across → `"Enine kes: <h> mm şerit (Şerit A)"`
- Sütun: `"Şerit A'dan <w> mm kes"`
- Sütundaki parçalar: `"  → <h> mm kes: parça <label>"`; sütundan dar parçada ek satır `"  → eni <w> mm'ye kes: parça <label>"`

- [ ] **Step 1: Failing tests**:
  - `optimize` 11×(720×560) → `best.stats.sheetCount === 1`; `byDirection.along` ve `byDirection.across` ikisi de tanımlı, `strategy.direction` uygun
  - `compareLayouts`: unplaced'ı az olan, sheetCount'u fazla olsa bile önce gelir
  - **performans:** 300 rastgele parça (seed 7) `optimize` < 3000 ms
  - `cutSteps` tek parça 720×560, `packStrips(..., {along, area, first, min})` sonucunun ilk plakası → `["Kenar tıraşı: dört kenardan 10 mm", "Boyuna kes: 560 mm şerit (Şerit A)", "Şerit A'dan 720 mm kes", "  → 560 mm kes: parça 1"]`
- [ ] **Step 2:** FAIL → **Step 3:** yaz (worker ve hook test edilmez, Task 11'de elle doğrulanır) → **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat: strateji karşılaştırma, kesim talimatları, worker`.

### Task 8: Kayıt (IndexedDB) ve JSON içe/dışa aktarma

**Files:**
- Create: `src/storage/db.ts`, `src/storage/repo.ts`, `src/storage/io.ts`
- Test: `src/storage/repo.test.ts`, `src/storage/io.test.ts`

**Interfaces:**
- Produces:
  - `db` (Dexie `'dolap-hesap'`, v1): `projects: Table<Project, string>` (`'id, updatedAt'`), `meta: Table<{ key: string; value: unknown }, string>`
  - `listProjects(): Promise<Project[]>` (updatedAt ↓), `getProject(id): Promise<Project | undefined>`, `saveProject(p): Promise<void>` (updatedAt = Date.now()), `deleteProject(id): Promise<void>`, `createProject(name: string, customer: string): Promise<Project>` (varsayılan ayarların kopyası), `getDefaultSettings(): Promise<Settings>` (meta yoksa `DEFAULT_SETTINGS`), `saveDefaultSettings(s): Promise<void>`
  - `exportProject(p: Project): string` → `{ app: 'dolap-hesap', schemaVersion: 1, project }` girintili JSON
  - `parseProjectFile(text: string): { ok: true; project: Project } | { ok: false; error: string }` — yeni `id`, `name` sonuna " (içe aktarıldı)"

- [ ] **Step 1: Failing tests** (`import 'fake-indexeddb/auto'`):
  - create → list'te görünür; save sonrası updatedAt artar; delete sonrası yok
  - `getDefaultSettings` ilk çağrıda `DEFAULT_SETTINGS`'e eşit; `saveDefaultSettings` sonrası `createProject` yeni ayarları kopyalar
  - export → parse roundtrip: modüller aynı, id farklı
  - Review Focus 5: `parseProjectFile('not json')` → `{ ok:false, error:'Dosya okunamadı: geçerli bir JSON değil' }`; `'{"app":"baska"}'` → `'Bu dosya bir Dolap Hesap projesi değil'`; `schemaVersion: 2` → `'Bu dosya daha yeni bir sürümden, uygulamayı güncelleyin'`; `modules` dizi değil veya modülde sayısal alan eksik → `'Proje dosyası bozuk'`
- [ ] **Step 2:** FAIL → **Step 3:** yaz → **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat: IndexedDB kayıt ve proje dosyası içe/dışa aktarma`.

### Task 9: Arayüz iskeleti, projeler sayfası, ayarlar sayfası

**Files:**
- Create: `src/ui/styles.css`, `src/ui/App.tsx` (değiştir), `src/ui/components/NumberInput.tsx`, `src/ui/components/Layout.tsx`, `src/ui/pages/ProjectsPage.tsx`, `src/ui/pages/SettingsPage.tsx`, `src/ui/components/SettingsForm.tsx`

**Interfaces:**
- Consumes: Task 8 repo/io, `parseMm`/`formatMm`.
- Produces: rotalar `#/` (Projeler), `#/ayarlar`, `#/p/:id` (Task 10), `#/p/:id/m/:mid` (Task 10), `#/p/:id/parcalar` (Task 11), `#/p/:id/kesim` (Task 11). `NumberInput` props: `{ label: string; value: number; onChange(v: number): void; suffix?: string; min?: number }` — `inputMode="decimal"`, kullanıcı yazarken metni tutar, yalnızca `parseMm` geçerli sayı dönünce `onChange` çağırır, odaktan çıkınca son geçerli değere döner (Review Focus 1). `SettingsForm` props: `{ value: Settings; onChange(s: Settings): void }` (malzeme ekle/sil/düzenle dahil; Task 10 proje ayarlarında da kullanır).

- [ ] **Step 1:** `styles.css`: CSS değişkenleriyle sade, açık renk tema; `.no-print` yazdırmada gizli; dokunma hedefi ≥ 44 px; tek sütunlu mobil düzen, ≥ 900 px'te iki sütun.
- [ ] **Step 2:** ProjectsPage: liste (ad, müşteri, modül sayısı, tarih), "Yeni proje" (ad + müşteri), "Dosyadan aç" (`<input type=file accept=".json">` → `parseProjectFile`, hatayı göster), silme onaylı. SettingsPage: `getDefaultSettings` → `SettingsForm` → kaydet.
- [ ] **Step 3:** `npm run build` hatasız; `npm run dev` ile 375 px'te proje oluştur, sayfayı yenile, proje duruyor.
- [ ] **Step 4:** Commit: `feat: projeler ve ayarlar sayfaları`.

### Task 10: Proje sayfası ve modül düzenleyici

**Files:**
- Create: `src/ui/pages/ProjectPage.tsx`, `src/ui/pages/ModuleEditorPage.tsx`, `src/ui/components/CabinetPreview.tsx`

**Interfaces:**
- Consumes: `createModule`, `MODULE_KIND_LABELS`, `generateModuleParts`, `doorParts`, `aggregateParts`, `SettingsForm`, `NumberInput`.
- Produces: `CabinetPreview` props `{ module: CabinetModule; settings: Settings }` — önden SVG: gövde dış çizgisi, yanlar/taban/tavan kalınlıkları, raflar, dikmeler, kapak çizgileri, ölçü yazıları.

- [ ] **Step 1:** ProjectPage: proje adı/müşteri düzenlenebilir; modül kartları (ad, tip, W×H×D, adet, hata rozeti); "Modül ekle" (5 tip), kopyala, sil; sekmeler: Modüller | Parça listesi | Kesim planı | Proje ayarları (`SettingsForm`); "Dosyaya kaydet" (`exportProject` → `<a download="<ad>.json">`). Her değişiklik `saveProject`.
- [ ] **Step 2:** ModuleEditorPage: ad, tip, en/boy/derinlik/adet/ayak, birleşim (iki radyo, Türkçe "Yanlar boydan" / "Taban-tavan boydan"), tavan var/yok, kuşak, raf, dikme, kapak tipi, kapak sayısı (Otomatik/1/2/3/4), sol/sağ kenar ezmesi. Altında `CabinetPreview` ve bu modülün canlı parça tablosu; `validateModule` hataları kırmızı kutuda.
- [ ] **Step 3:** Elle doğrula: alt dolap 600×820×560 → tabloda Yan 720×560 ×2, Kapak 717×597; W=30 girince hata görünür, uygulama çökmez.
- [ ] **Step 4:** Commit: `feat: proje sayfası ve modül düzenleyici`.

### Task 11: Parça listesi ve kesim planı sayfaları

**Files:**
- Create: `src/ui/pages/PartsPage.tsx`, `src/ui/pages/CutPlanPage.tsx`, `src/ui/components/SheetSvg.tsx`

**Interfaces:**
- Consumes: `generateProjectParts`, `aggregateParts`, `buildCutJobs`, `useOptimizer`, `cutSteps`, `sheetPlacements`.
- Produces: `SheetSvg` props `{ sheet: SheetLayout; input: OptimizeInput; title: string }` — plaka ölçeğe göre, parçalar numaralı, artıklar taralı, damarlı plakada damar yönü oku.

- [ ] **Step 1:** PartsPage: malzemeye göre gruplu tablo (No, Ölçü boy×en, Adet, Damar, Nerede kullanılıyor), malzeme başına toplam m² ve tahmini plaka sayısı, modül hataları üstte, "Yazdır".
- [ ] **Step 2:** CutPlanPage: malzeme başına:
  - **Yön karşılaştırma kutusu:** Boyuna / Enine → plaka sayısı, fire %, kesim adedi; en iyisi "Önerilen" etiketli; kullanıcı diğerini seçebilir.
  - Seçili yerleşimde her plaka için `SheetSvg` + numaralı `cutSteps` listesi + artık parçalar (≥ 100×100).
  - `unplaced` varsa kırmızı uyarı: `"<label> numaralı parça (<l>×<w>) plakaya sığmıyor"`, sebep `grain` ise sonuna `" — damar yönü nedeniyle döndürülemiyor"` (Review Focus 2 ve 4).
  - Hesap sürerken "Hesaplanıyor…".
  - "Yazdır": her plaka ayrı sayfada (`break-after: page`).
- [ ] **Step 3:** Elle doğrula: 6 alt + 5 üst + 1 boy dolaplı örnek mutfak → plaka sayıları mantıklı, SVG'de çakışma yok, yazdırma önizlemesi okunur; 2900 boy yanlı gardırop → uyarı görünür.
- [ ] **Step 4:** Commit: `feat: parça listesi ve kesim planı sayfaları`.

### Task 12: PWA ve GitHub Pages yayını

**Files:**
- Modify: `vite.config.ts`
- Create: `public/icon.svg`, `.github/workflows/deploy.yml`, `README.md`

**Interfaces:**
- Consumes: Task 1 `BASE_PATH`.

- [ ] **Step 1:** `VitePWA({ registerType: 'autoUpdate', manifest: { name: 'Dolap Hesap', short_name: 'Dolap', lang: 'tr', display: 'standalone', theme_color, background_color, icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }] } })`. Basit dolap simgeli `icon.svg`.
- [ ] **Step 2:** `deploy.yml`: `main`'e push'ta → Node 22, `npm ci`, `npm test`, `BASE_PATH=/${{ github.event.repository.name }}/ npm run build`, `actions/upload-pages-artifact` (dist), `actions/deploy-pages`. İzinler: `pages: write`, `id-token: write`.
- [ ] **Step 3:** `README.md` (Türkçe): ne işe yarar, telefona ekleme, Pages'i açma (Settings → Pages → Source: GitHub Actions).
- [ ] **Step 4:** `npm test` hepsi PASS; `BASE_PATH=/dolap-hesap/ npm run build && npx vite preview --base /dolap-hesap/` → sayfa açılıyor, yenilemede rota korunuyor, DevTools'ta service worker kayıtlı, çevrimdışı modda yeniden yükleme çalışıyor.
- [ ] **Step 5:** Commit: `feat: PWA ve GitHub Pages yayını`. Repo adı ve push için kullanıcıya sor.
