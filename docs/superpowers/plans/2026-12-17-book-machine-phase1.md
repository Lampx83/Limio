# Máy tạo sách, giai đoạn 1: sổ cái hạt nhân của bốn sách có sẵn

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng sổ cái (hạt nhân → Lesson → Book → Collection, kèm quan hệ trước–sau) trong database của web, nhập dữ liệu thật của English Idioms, Vietnamese Idioms, HSK và Tiếng Anh 6, và hiện thành một cây chỉ đọc ở trang quản trị Học liệu.

**Architecture:** Một thư viện thuần TypeScript `apps/web/src/lib/bookMachine/` (kiểu, định nghĩa loại hạt nhân và thành phần, bộ nhập mỗi sách, bộ kiểm tra sổ cái) không đụng database; một lớp lưu mỏng ghi sổ cái vào bốn bảng Prisma mới bằng upsert; một script nhập chạy cả bốn sách; một trang `/admin/tien-do-hoc-lieu/cay` đọc sổ cái và đo «đã có gì» bằng `loadLessonRows` có sẵn. Giai đoạn này chỉ đọc: trang Học liệu hiện tại, `Profile`, `STANDARD_STEPS` và mọi máy làm việc giữ nguyên, không việc nào bị máy mới giao.

**Tech Stack:** TypeScript, Next.js 14 App Router, Prisma 5 + PostgreSQL, vitest (`apps/web/vitest.config.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-17-book-machine-design.md` (thầy duyệt 17/12/2026; đọc cả mục 10b).

## Global Constraints

- Trả lời, ghi chú, chuỗi giao diện bằng tiếng Việt; tên hàm, kiểu, bảng bằng tiếng Anh.
- **Chỉ đọc ở giai đoạn 1:** không đổi `courseProfiles.ts`, `courseItems.ts`, `courseMaterials.ts`; không xếp việc cho máy nào; không đụng máy 232 và không ghi vào database `Course`/`Module`/`Lesson`/`ContentItem`.
- «Không bịa»: chỗ không có dữ liệu thật (ngữ pháp HSK, quan hệ «ôn lại», họ tình huống ngoài English Idioms) ghi `gaps`, không đoán. Trường nguồn của thành ngữ Việt giữ nguyên trạng thái trong `book1.json`.
- Không xoá dữ liệu: lớp lưu chỉ upsert; hàng không còn trong lần nhập mới được báo, không bị xoá.
- Thay đổi schema chỉ qua `prisma migrate` (sinh SQL bằng `prisma migrate diff`, không chạy Docker trên Mac).
- Ba module nghiệp vụ (`core-lms`, `core-feedback`, `core-gamification`) không import lẫn nhau; mã mới nằm ở `apps/web` (tầng orchestration) và `packages/db`.
- English Idioms chỉ ở limio.vn; không viết cứng theo tên miền.
- Cấu trúc web Khoá → Chặng → Bài không đổi; Collection chỉ nằm trong sổ cái.
- Làm trên nhánh mới `feat/may-tao-sach-1` cắt từ `origin/main`, trong thư mục repo chính hoặc một worktree riêng theo luật worktree của thầy; commit thiết kế `6c155e40` (trên `feat/idioms-sach-book-2-36`) cherry-pick sang nhánh mới.

## Review Focus

Năm điều bản thiết kế ngầm mong nhưng không nêu thành test; mỗi dòng đã có test ở task chủ.

1. **Nhập hai lần không nhân đôi dữ liệu** (Task 6: `saveLedger` chạy hai lần cho cùng sổ cái, số hàng không đổi).
2. **Một thành ngữ xuất hiện ở hai Lesson** (id lặp trong `syllabus.json`): kiểm tra báo lỗi, không im lặng nhập một bản (Task 2).
3. **Phần dư của Book cuối**: 177 Lesson chia 5 bài một Book cho Book 36 chỉ 2 bài, và Book đó không thuộc Collection nào (Task 3).
4. **Từ HSK có khoảng trắng thừa, rỗng hay lặp giữa các bài** chỉ thành một hạt nhân, ở bài đầu tiên gặp nó (Task 5).
5. **Thành ngữ Việt chưa có nguồn**: trạng thái nguồn đi theo hạt nhân đúng như `book1.json`, không bị làm tròn thành «đã xác minh» (Task 4).

---

## File Structure

| Tệp | Trách nhiệm |
|---|---|
| `apps/web/src/lib/bookMachine/types.ts` | Kiểu `Tier`, `ComponentDef`, `NucleusKind`, `Ledger` và các phần của nó. Không có logic. |
| `apps/web/src/lib/bookMachine/kinds.ts` | Ba loại hạt nhân `idiom`, `vocab`, `grammar` kèm công thức (danh sách thành phần). |
| `apps/web/src/lib/bookMachine/validate.ts` | `validateLedger`: kiểm tra mọi ràng buộc của sổ cái. |
| `apps/web/src/lib/bookMachine/importers/englishIdioms.ts` | `ledgerFromIdiomSyllabus`. |
| `apps/web/src/lib/bookMachine/importers/vietnameseIdioms.ts` | `ledgerFromVietnameseBook1`. |
| `apps/web/src/lib/bookMachine/importers/english6.ts` | `ledgerFromEnglish6Units`. |
| `apps/web/src/lib/bookMachine/importers/hsk.ts` | `ledgerFromHskRows`. |
| `apps/web/src/lib/bookMachine/save.ts` | `saveLedger`: ghi sổ cái vào database bằng upsert. |
| `apps/web/src/lib/bookMachine/coverage.ts` | `coverageForLessons`: ghép Lesson của sổ cái với `LessonRow` của web để biết «có / thiếu». |
| `apps/web/scripts/book-machine/import-existing.ts` | CLI nhập cả bốn sách rồi in báo cáo. |
| `apps/web/scripts/book-machine/hsk-rows.sql` | Truy vấn chỉ đọc chạy trên 224 để lấy từ HSK. |
| `apps/web/scripts/content/tieng-anh-6/export_units.py` | Xuất `UNITS` của `syllabus.py` thành JSON. |
| `packages/db/prisma/schema.prisma` + migration | Bốn bảng `BmSeries`, `BmGroup`, `BmNucleus`, `BmPlacement`, `BmRelation`. |
| `apps/web/src/app/admin/tien-do-hoc-lieu/cay/page.tsx`, `TreeView.tsx`, `loadTree.ts` | Trang cây chỉ đọc. |
| `docs/van-hanh/may-tao-sach.md` | Hướng dẫn vận hành ngắn. |

---

### Task 1: Kiểu và định nghĩa loại hạt nhân

**Files:**
- Create: `apps/web/src/lib/bookMachine/types.ts`
- Create: `apps/web/src/lib/bookMachine/kinds.ts`
- Test: `apps/web/src/lib/bookMachine/kinds.test.ts`

**Interfaces:**
- Consumes: `ComponentKey` từ `apps/web/src/lib/courseProfiles.ts` (`"chu"|"tu"|"am"|"baitap"|"tranh"|"phim"`).
- Produces (mọi task sau dùng):
  ```ts
  export type Tier = "nucleus" | "lesson" | "book" | "collection";
  export type GroupTier = "collection" | "book" | "lesson";
  export type NucleusKindKey = "idiom" | "vocab" | "grammar";
  export interface ComponentDef {
    key: string; label: string; tier: Tier; needs: string[];
    resource?: "gpu" | "cpu";
    /** đo được trực tiếp trong database web theo ComponentKey có sẵn */
    measure?: ComponentKey;
  }
  export interface NucleusKind { key: NucleusKindKey; label: string; components: ComponentDef[] }
  export interface LedgerNucleus { key: string; kind: NucleusKindKey; label: string; data: Record<string, unknown> }
  export interface LedgerGroup { code: string; tier: GroupTier; title: string; orderIndex: number; parentCode: string | null }
  export interface LedgerPlacement { lessonCode: string; nucleusKey: string; position: number }
  export type RelationKind = "sequence" | "review_of" | "same_family";
  export interface LedgerRelation { kind: RelationKind; fromCode: string; toCode: string; fromType: "group" | "nucleus"; toType: "group" | "nucleus"; source: string }
  export interface Ledger {
    seriesKey: string; title: string;
    nuclei: LedgerNucleus[]; groups: LedgerGroup[]; placements: LedgerPlacement[]; relations: LedgerRelation[];
    /** những chỗ chưa có dữ liệu thật, ghi bằng tiếng Việt */
    gaps: string[];
  }
  export const KINDS: Record<NucleusKindKey, NucleusKind>;
  export function kindOf(key: NucleusKindKey): NucleusKind;
  ```

- [ ] **Step 1: Write the failing test** `kinds.test.ts`:
  ```ts
  import { describe, expect, it } from "vitest";
  import { KINDS, kindOf } from "./kinds";
  describe("kinds", () => {
    it("idiom có đúng 14 thành phần như thành ngữ English Idioms đang có", () => {
      expect(kindOf("idiom").components.map((c) => c.key)).toEqual([
        "meaning","ipa","audio","examples","tip","origin","origin_picture","ink_picture","film","short","quiz","review_card","web","flipbook",
      ]);
    });
    it("mọi needs trỏ tới thành phần có thật cùng loại và không có vòng", () => {
      for (const k of Object.values(KINDS)) {
        const keys = new Set(k.components.map((c) => c.key));
        for (const c of k.components) for (const n of c.needs) expect(keys.has(n), `${k.key}.${c.key} cần ${n}`).toBe(true);
        const seen = new Set<string>();
        for (const c of k.components) { for (const n of c.needs) expect(seen.has(n), `${k.key}.${c.key} cần ${n} đứng sau nó`).toBe(true); seen.add(c.key); }
      }
    });
    it("thành phần đo được trong database khai measure đúng ComponentKey", () => {
      const m = Object.fromEntries(kindOf("idiom").components.filter((c) => c.measure).map((c) => [c.key, c.measure]));
      expect(m).toEqual({ web: "chu", audio: "am", quiz: "baitap", ink_picture: "tranh", film: "phim" });
    });
    it("flipbook thuộc tầng book, film thuộc tầng nucleus", () => {
      const byKey = Object.fromEntries(kindOf("idiom").components.map((c) => [c.key, c.tier]));
      expect(byKey.flipbook).toBe("book"); expect(byKey.film).toBe("nucleus");
    });
  });
  ```
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/kinds.test.ts`. Expected: FAIL (không tìm thấy `./kinds`).
- [ ] **Step 3: Implement** `types.ts` đúng chữ ký trên và `kinds.ts` với `KINDS`. `idiom`: 14 thành phần theo thứ tự test, `needs` lấy từ `STANDARD_STEPS` (`audio` cần `meaning`; `film` cần `ink_picture`; `short` cần `film`; `flipbook` cần `ink_picture`, `audio`, `web`; …), `resource: "gpu"` cho `ink_picture`, `origin_picture`, `film`, `short`; `origin` chỉ ghi chú «chỉ khi có nguồn thật». `vocab`: `meaning, reading, audio, example, picture, card, quiz`. `grammar`: `rule, examples, quiz`. Một dòng nhãn tiếng Việt mỗi thành phần.
- [ ] **Step 4: Run** lại lệnh trên. Expected: PASS (4 test).
- [ ] **Step 5: Commit** `git add apps/web/src/lib/bookMachine/types.ts apps/web/src/lib/bookMachine/kinds.ts apps/web/src/lib/bookMachine/kinds.test.ts && git commit -m "feat(may-tao-sach): kiểu sổ cái và công thức loại hạt nhân"`

---

### Task 2: Bộ kiểm tra sổ cái

**Files:**
- Create: `apps/web/src/lib/bookMachine/validate.ts`
- Test: `apps/web/src/lib/bookMachine/validate.test.ts`

**Interfaces:**
- Consumes: `Ledger` (Task 1).
- Produces: `export function validateLedger(ledger: Ledger): string[]` — danh sách lỗi tiếng Việt, rỗng là hợp lệ. Dùng `export function assertValid(ledger: Ledger): void` ném `Error` ghép các lỗi.

- [ ] **Step 1: Write the failing test** `validate.test.ts` với sổ cái nhỏ dựng sẵn `base()` (1 Collection, 1 Book, 1 Lesson, 2 hạt nhân). Các test:
  - `"sổ cái hợp lệ không có lỗi"` → `validateLedger(base())` bằng `[]`.
  - `"nucleus key lặp thì báo"` (hai hạt nhân cùng `kind` và `key`) → có lỗi chứa `"lặp"` và key đó (Review Focus 2).
  - `"hạt nhân xếp ở hai Lesson thì báo"` → lỗi chứa `"hai Lesson"`.
  - `"placement trỏ tới hạt nhân hoặc Lesson không có"` → lỗi chứa `"không có"`.
  - `"Lesson không thuộc Book, Book thuộc Lesson"` (cha sai tầng) → lỗi chứa `"tầng"`.
  - `"position không liền từ 1"` → lỗi chứa `"liền"`.
  - `"quan hệ sequence tạo vòng"` (A→B→A) → lỗi chứa `"vòng"`.
  - `"quan hệ trỏ tới mã không có"` → lỗi chứa `"không có"`.
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/validate.test.ts`. Expected: FAIL (thiếu `./validate`).
- [ ] **Step 3: Implement** `validateLedger` và `assertValid`. Phát hiện vòng bằng duyệt sâu trên các quan hệ `sequence`.
- [ ] **Step 4: Run** lại. Expected: PASS.
- [ ] **Step 5: Commit** `feat(may-tao-sach): bộ kiểm tra sổ cái`

---

### Task 3: Bộ nhập English Idioms

**Files:**
- Create: `apps/web/src/lib/bookMachine/importers/englishIdioms.ts`
- Test: `apps/web/src/lib/bookMachine/importers/englishIdioms.test.ts`

**Interfaces:**
- Consumes: `Ledger`, `assertValid`.
- Produces:
  ```ts
  export interface IdiomSyllabus { lessons: { n: number; title: string; family: string; idioms: { id: string; i: string; m: string; level: number; qq?: number | null }[] }[] }
  export function ledgerFromIdiomSyllabus(syllabus: IdiomSyllabus, bookNames: Record<string, string>): Ledger;
  ```
  `seriesKey = "english-idioms"`. Mã nhóm: Lesson `l<n>`, Book `b<k>`, Collection `c<j>`. Hạt nhân `kind: "idiom"`, `key = id`, `label = i`, `data = { meaning: m, level, family, qq }`. Book gom theo luật của `apps/web/scripts/content/english-idioms/syllabus/parts.py`: chia 5 bài một Book, nếu Book cuối chỉ có 1 bài thì nhập vào Book trước. Collection gom 5 Book liên tiếp, **Book có dưới 5 bài (Book 36 «Extra») không thuộc Collection nào** (`parentCode: null`). Tên Book lấy từ `bookNames[String(k)]`, thiếu thì `"Book k"`. Quan hệ `sequence`, `source: "thứ tự trong đề cương"`: Lesson n → n+1, Book k → k+1, Collection j → j+1 (Lesson/Book/Collection cùng tầng). Không nhập quan hệ `review_of`, ghi `gaps` một dòng: «Quan hệ bài ôn lấy mẫu từ Book trước: chưa có dữ liệu».

- [ ] **Step 1: Write the failing test** hai nhóm:
  - Fixture nhỏ (7 Lesson, 6 thành ngữ mỗi Lesson trừ Lesson 7 có 4): `"chia Book 5 bài, phần dư thành Book riêng không có Collection"` (Book 2 có 2 Lesson, `parentCode` null; Review Focus 3); `"một Lesson thừa đúng 1 bài thì nhập vào Book trước"` (11 Lesson → 2 Book có 5 và 6 bài); `"không bịa quan hệ ôn lại"` (không quan hệ `review_of`, `gaps` chứa `"chưa có dữ liệu"`); `"label và data lấy đúng từ đề cương"`; `"kết quả qua assertValid"`.
  - Dữ liệu thật, đọc `apps/web/scripts/content/english-idioms/syllabus/syllabus.json` và `module_names.json` bằng `fs`: `nuclei.length === 1059`, 177 Lesson, 36 Book, 7 Collection, Book 36 có đúng 2 Lesson và không có Collection, `assertValid` không ném.
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/importers/englishIdioms.test.ts`. Expected: FAIL (thiếu module).
- [ ] **Step 3: Implement** `ledgerFromIdiomSyllabus` đúng quy tắc trên; id lặp để `assertValid` bắt, không tự khử trùng.
- [ ] **Step 4: Run** lại. Expected: PASS, kể cả test dữ liệu thật (1059 / 177 / 36 / 7).
- [ ] **Step 5: Commit** `feat(may-tao-sach): nhập English Idioms vào sổ cái`

---

### Task 4: Bộ nhập Vietnamese Idioms

**Files:**
- Create: `apps/web/src/lib/bookMachine/importers/vietnameseIdioms.ts`
- Test: `apps/web/src/lib/bookMachine/importers/vietnameseIdioms.test.ts`

**Interfaces:**
- Consumes: `Ledger`.
- Produces:
  ```ts
  export interface VietnameseBook1 { idioms: { n: number; lesson: number; lesson_name: string; idiom: string; type: string; meaning_vi: string; meaning_en?: string; source?: { status?: string } | null; confidence?: string | number | null }[] }
  export function ledgerFromVietnameseBook1(book: VietnameseBook1): Ledger;
  ```
  `seriesKey = "vietnamese-idioms"`; 1 Book `b1`, mỗi giá trị `lesson` khác nhau là một Lesson `l<lesson>` tên `lesson_name`; `key = String(n)`, `label = idiom`, `data = { type, meaning_vi, meaning_en, sourceStatus: source?.status ?? null, confidence }`. `gaps`: «Kế hoạch 12 Book chỉ có trong tài liệu, chưa vào dữ liệu», «Không có Collection». Quan hệ `sequence` giữa các Lesson theo `lesson`.

- [ ] **Step 1: Write the failing test**: fixture 3 thành ngữ ở 2 Lesson, trong đó một cụm có `source: { status: "chua_xac_minh" }` và một cụm không có `source`; assert `data.sourceStatus` lần lượt `"chua_xac_minh"` và `null`, **không** bao giờ có giá trị «đã xác minh» sinh ra từ code (Review Focus 5); `1 Book, 2 Lesson, 3 hạt nhân`; dữ liệu thật đọc `apps/web/scripts/content/vietnamese-idioms/book1.json`: `nuclei.length === 30`, mọi `lesson` là số nguyên ≥ 1, `assertValid` không ném.
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/importers/vietnameseIdioms.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `ledgerFromVietnameseBook1`.
- [ ] **Step 4: Run** lại. Expected: PASS.
- [ ] **Step 5: Commit** `feat(may-tao-sach): nhập Vietnamese Idioms vào sổ cái`

---

### Task 5: Bộ nhập Tiếng Anh 6 và HSK

**Files:**
- Create: `apps/web/scripts/content/tieng-anh-6/export_units.py`, `apps/web/scripts/content/tieng-anh-6/units.json` (kết quả xuất)
- Create: `apps/web/src/lib/bookMachine/importers/english6.ts`, `apps/web/src/lib/bookMachine/importers/hsk.ts`, `apps/web/scripts/book-machine/hsk-rows.sql`
- Test: `apps/web/src/lib/bookMachine/importers/english6.test.ts`, `apps/web/src/lib/bookMachine/importers/hsk.test.ts`

**Interfaces:**
- Consumes: `Ledger`.
- Produces:
  ```ts
  // english6.ts
  export interface English6Unit { n: number; en: string; vi: string; vocab: [string, string, string, string][]; grammar: string[] }
  export function ledgerFromEnglish6Units(units: English6Unit[]): Ledger;   // seriesKey "english-global"
  // hsk.ts
  export interface HskRow { course: string; lessonTitle: string; lessonOrder: number; terms: string[] }
  export function ledgerFromHskRows(rows: HskRow[]): Ledger;                // seriesKey "hsk"
  ```
  Tiếng Anh 6: Book `b1` = «Lớp 6 · Tập 1», mỗi Unit là một Lesson `u<n>`; hạt nhân `vocab` (`key = từ`, `data = {pos, ipa, meaning}`) và `grammar` (`key = u<n>-g<i>`, `label` = chuỗi ngữ pháp); mỗi hạt nhân xếp vào Unit của nó. HSK: mỗi `course` (`hsk-N-goc`) là một Book `hskN`, mỗi Lesson có trong `rows` là một Lesson `hskN-<lessonOrder>`; hạt nhân `vocab`, `key = từ` đã `trim`, bỏ chuỗi rỗng, **một từ chỉ là một hạt nhân, đặt ở Lesson đầu tiên (theo `lessonOrder`) có từ đó**; không có Collection; `gaps`: «Điểm ngữ pháp HSK: chưa có nguồn dữ liệu có cấu trúc để nhập» và «Thứ tự bài trong HSK lấy theo lessonOrder của web».

- [ ] **Step 1: Write the failing tests**:
  - `english6.test.ts`: fixture 2 Unit; `vocab` và `grammar` đúng số lượng, mỗi hạt nhân đúng một placement; dữ liệu thật đọc `units.json`: số hạt nhân `vocab` bằng tổng `vocab.length` mọi Unit, mọi Unit có ít nhất 1 grammar, `assertValid` không ném (không khẳng định con số cụ thể khi chưa kiểm).
  - `hsk.test.ts`: fixture hai Lesson của `hsk-1-goc` chứa `["你好", " 谢谢 ", "", "你好"]` và `["你好", "再见"]` → đúng 3 hạt nhân (`你好`, `谢谢`, `再见`), `你好` ở Lesson đầu (Review Focus 4); hai course tạo hai Book; `gaps` chứa `"ngữ pháp"`; không hạt nhân `grammar` nào.
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/importers/english6.test.ts src/lib/bookMachine/importers/hsk.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `export_units.py` (in `UNITS` thành JSON mảng `{n,en,vi,vocab,grammar}` ra `units.json`, chạy `python3 export_units.py`; nhẹ, chạy được trên Mac), hai bộ nhập, và `hsk-rows.sql`: truy vấn chỉ đọc trả JSON một dòng mỗi (course, Lesson) với `terms` lấy từ `ContentItem.payload->'items'->>'term'` của các khối `type='vocab_list'`, `course` khớp `^hsk-[1-9]-goc$`, sắp theo `m."orderIndex", l."orderIndex"` (bảng `Module` **không** có cột `order`).
- [ ] **Step 4: Run** lại. Expected: PASS.
- [ ] **Step 5: Commit** `feat(may-tao-sach): nhập Tiếng Anh 6 và HSK vào sổ cái`

---

### Task 6: Bốn bảng Prisma và lớp lưu

**Files:**
- Modify: `packages/db/prisma/schema.prisma` (cuối tệp)
- Create: `packages/db/prisma/migrations/20261217100000_book_machine_ledger/migration.sql`
- Create: `apps/web/src/lib/bookMachine/save.ts`
- Test: `apps/web/src/lib/bookMachine/save.test.ts`

**Interfaces:**
- Consumes: `Ledger`, `assertValid`.
- Produces:
  ```ts
  export interface LedgerStore { /* phần tối thiểu của PrismaClient mà saveLedger dùng, để test thay thế được */ }
  export interface SaveReport { series: string; groups: number; nuclei: number; placements: number; relations: number; stale: { groups: number; nuclei: number } }
  export async function saveLedger(db: LedgerStore, ledger: Ledger): Promise<SaveReport>;
  export async function loadLedger(db: LedgerStore, seriesKey: string): Promise<Ledger | null>;
  ```
  Bảng (Prisma, tên model `BmSeries`, `BmGroup`, `BmNucleus`, `BmPlacement`, `BmRelation`): `BmSeries(id uuid, key @unique, title, gaps Json, updatedAt)`; `BmGroup(id, seriesId, code, tier, title, orderIndex, parentId?, seenAt)` `@@unique([seriesId, code])`; `BmNucleus(id, seriesId, kind, key, label, data Json, seenAt)` `@@unique([seriesId, kind, key])`; `BmPlacement(id, lessonId, nucleusId, position)` `@@unique([lessonId, nucleusId])`; `BmRelation(id, seriesId, kind, fromType, fromCode, toType, toCode, source)` `@@unique([seriesId, kind, fromType, fromCode, toType, toCode])`. Quan hệ khoá ngoại `onDelete: Cascade` từ `BmSeries`. `saveLedger` chạy trong một transaction, upsert theo khoá tự nhiên, đặt `seenAt = now` cho hàng có trong lần nhập, đếm `stale` là hàng cùng series có `seenAt` cũ hơn, **không xoá**.

- [ ] **Step 1: Write the failing test** `save.test.ts` với kho giả trong bộ nhớ (một lớp `FakeStore` cài `LedgerStore`): `"lưu hai lần cho cùng sổ cái không nhân đôi hàng"` (đếm hàng mỗi bảng sau lần 1 và 2 bằng nhau; Review Focus 1); `"hạt nhân biến mất khỏi lần nhập sau được báo stale, không bị xoá"` (nhập lại sổ cái thiếu một hạt nhân → `stale.nuclei === 1` và hàng vẫn còn); `"loadLedger trả lại đúng sổ cái đã lưu"` (round-trip bằng `toEqual` sau khi sắp theo `code`/`key`); `"sổ cái không hợp lệ thì không ghi gì"` (ném, kho trống).
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/save.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**: thêm 5 model vào `schema.prisma`; sinh SQL bằng `git show HEAD:packages/db/prisma/schema.prisma > /tmp/old.prisma` (đặt vào thư mục scratchpad) rồi `pnpm --filter @feedbackme/db exec prisma migrate diff --from-schema-datamodel <old> --to-schema-datamodel prisma/schema.prisma --script` ghi vào `migration.sql`; chạy `pnpm db:generate`; cài `saveLedger`/`loadLedger` dùng `$transaction` và `upsert`.
- [ ] **Step 4: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/save.test.ts` rồi `pnpm --filter @feedbackme/db exec prisma validate`. Expected: test PASS, `The schema ... is valid`.
- [ ] **Step 5: Commit** `feat(may-tao-sach): bảng sổ cái và lớp lưu`

---

### Task 7: Script nhập cả bốn sách và so với web

**Files:**
- Create: `apps/web/scripts/book-machine/import-existing.ts`
- Create: `apps/web/src/lib/bookMachine/coverage.ts`
- Test: `apps/web/src/lib/bookMachine/coverage.test.ts`

**Interfaces:**
- Consumes: bốn bộ nhập (Task 3–5), `saveLedger`, `assertValid`, `LessonRow` từ `apps/web/src/lib/courseMaterials.ts`.
- Produces:
  ```ts
  // coverage.ts
  export interface LessonCoverage { lessonCode: string; webLesson: string | null; have: Partial<Record<ComponentKey, number>> }
  export function coverageForLessons(ledger: Ledger, rows: LessonRow[], match: (g: LedgerGroup, r: LessonRow) => boolean): { lessons: LessonCoverage[]; unmatchedLedger: string[]; unmatchedWeb: string[] };
  export function idiomLessonMatch(g: LedgerGroup, r: LessonRow): boolean;  // so khớp tiêu đề Lesson sau dấu « · »
  ```
  Script: `pnpm --filter @feedbackme/web exec tsx scripts/book-machine/import-existing.ts [--save] [--hsk-rows <tệp.json>]`. Không có `--save` thì chỉ nhập, kiểm tra và in báo cáo (số hạt nhân, Lesson, Book, Collection, `gaps` mỗi sách). Có `--save` thì `saveLedger` vào database trỏ bởi `DATABASE_URL`. Với English Idioms in thêm danh sách Lesson của sổ cái không khớp Lesson web và ngược lại (không tự sửa; báo thầy khi lệch).

- [ ] **Step 1: Write the failing test** `coverage.test.ts`: fixture 2 Lesson sổ cái (`Working Hard and Taking It Easy`, `When Learning Gets Tough`) và 4 `LessonRow` web có tiêu đề `Lesson 1 · Working Hard and Taking It Easy`, `Lesson 2 · When Learning Gets Tough`, `Start here · How to learn idioms on your own`, `Book 1 review`; assert `idiomLessonMatch` khớp hai Lesson đầu, `unmatchedWeb` đúng là hai dòng còn lại, `unmatchedLedger` rỗng, `have` lấy từ `LessonRow.has` của Lesson khớp.
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/coverage.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `coverage.ts` và `import-existing.ts` (script đọc `syllabus.json`, `module_names.json`, `book1.json`, `units.json` bằng `fs`; HSK đọc tệp `--hsk-rows` do `ssh 224 "docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At" < apps/web/scripts/book-machine/hsk-rows.sql > <scratchpad>/hsk-rows.json` tạo ra, thiếu tham số thì bỏ HSK và in «HSK: chưa nhập»).
- [ ] **Step 4: Run** test, rồi chạy script không `--save`: `pnpm --filter @feedbackme/web exec tsx scripts/book-machine/import-existing.ts`. Expected: test PASS; báo cáo in `english-idioms: 1059 hạt nhân, 177 Lesson, 36 Book, 7 Collection`, `vietnamese-idioms: 30 hạt nhân`, `english-global` có số hạt nhân bằng tổng từ + ngữ pháp trong `units.json`.
- [ ] **Step 5: Commit** `feat(may-tao-sach): script nhập sổ cái và đối chiếu với web`

---

### Task 8: Trang cây chỉ đọc

**Files:**
- Create: `apps/web/src/app/admin/tien-do-hoc-lieu/cay/page.tsx`, `TreeView.tsx`, `loadTree.ts`
- Modify: `apps/web/src/app/admin/tien-do-hoc-lieu/page.tsx` (thêm một liên kết «Cây hạt nhân» cạnh tiêu đề)
- Test: `apps/web/src/app/admin/tien-do-hoc-lieu/cay/TreeView.test.tsx`

**Interfaces:**
- Consumes: `loadLedger`, `coverageForLessons`, `idiomLessonMatch`, `loadLessonRows`/`loadProfiles` từ `../loadMaterials`, `KINDS`.
- Produces: `loadTree.ts` xuất `export async function loadTree(seriesKey: string): Promise<TreeData | null>` với
  ```ts
  export interface TreeData { title: string; gaps: string[]; collections: TreeCollection[]; looseBooks: TreeBook[]; kindCounts: Record<string, number> }
  export interface TreeCollection { code: string; title: string; books: TreeBook[] }
  export interface TreeBook { code: string; title: string; lessons: TreeLesson[] }
  export interface TreeLesson { code: string; title: string; nuclei: { key: string; label: string; kind: string }[]; webMeasured: boolean; have: Partial<Record<ComponentKey, number>> }
  ```
  `TreeView({ data }: { data: TreeData })` là component thuần nhận dữ liệu, hiện Collection → Book → Lesson có thể mở ra danh sách hạt nhân; Book không thuộc Collection nằm dưới tiêu đề «Ngoài Collection»; mỗi chỗ `gaps` hiện bằng `.banner-info`; Lesson chưa đo được ghi «chưa đo» thay vì 0. Trang chỉ cho admin (cùng khuôn `page.tsx` cha: `auth()` + `isAdmin`), chọn sách bằng `?sach=<seriesKey>`, mặc định `english-idioms`; chưa có sổ cái (chưa nhập) hiện `<EmptyState>` nói chạy script nhập.

- [ ] **Step 1: Write the failing test** `TreeView.test.tsx` (theo khuôn `Items.test.tsx` kề bên): render `TreeView` với `TreeData` nhỏ (1 Collection, 2 Book trong đó 1 Book ngoài Collection, một `gaps`) và assert: thấy tiêu đề «Ngoài Collection», thấy chữ của `gaps`, Lesson có `webMeasured: false` hiện «chưa đo», Lesson đo được hiện số đếm `tu` và `am` đúng.
- [ ] **Step 2: Run** `pnpm --filter @feedbackme/web exec vitest run src/app/admin/tien-do-hoc-lieu/cay/TreeView.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** ba tệp và liên kết; tái dùng `.text-h1`, `.banner-info`, `<EmptyState>` theo CLAUDE.md §4.6; trên di động một cột.
- [ ] **Step 4: Run** test, rồi `pnpm --filter @feedbackme/web exec tsc --noEmit` và `pnpm --filter @feedbackme/web exec vitest run` (cả bộ test của web). Expected: tất cả PASS, không lỗi kiểu mới. Sau đó mở trang bằng `preview_start` (dev server cấu hình trong `.claude/launch.json`), nhập sổ cái vào database dev bằng `--save` và chụp trang `/admin/tien-do-hoc-lieu/cay` để thầy xem.
- [ ] **Step 5: Commit** `feat(may-tao-sach): trang cây hạt nhân chỉ đọc`

---

### Task 9: Tài liệu vận hành, PR, nhập vào production

**Files:**
- Create: `docs/van-hanh/may-tao-sach.md`
- Modify: `docs/van-hanh/tien-do-hoc-lieu.md` (thêm một dòng trỏ tới tài liệu mới)

**Interfaces:**
- Consumes: mọi task trước.
- Produces: tài liệu ghi cách chạy nhập (`--save`, `--hsk-rows`), cách đọc cây, và bảng «dữ liệu nào là thật, chỗ nào chưa có» của bốn sách (các dòng `gaps`).

- [ ] **Step 1: Verify** toàn bộ: `pnpm --filter @feedbackme/web exec vitest run`, `pnpm --filter @feedbackme/web exec tsc --noEmit`, `pnpm --filter @feedbackme/db exec prisma validate`. Expected: tất cả xanh. Nếu có test đỏ không phải do thay đổi này, ghi tên vào báo cáo, không giấu.
- [ ] **Step 2: Write** hai tệp tài liệu (tiếng Việt, ngắn).
- [ ] **Step 3: Commit** `docs(may-tao-sach): hướng dẫn vận hành sổ cái` rồi push nhánh `feat/may-tao-sach-1` và mở PR vào `main` (mô tả nêu: giai đoạn 1 chỉ đọc, thêm 5 bảng, không đổi trang Học liệu hiện tại; kết thúc bằng dòng «🤖 Generated with [Claude Code](https://claude.com/claude-code)»). Sau khi mở PR gọi `mcp__ccd_pr__get_status`, chưa gắn thì `bind_pr`; không tự hẹn giờ theo dõi CI.
- [ ] **Step 4: Sau khi PR merge và deploy xong** (kiểm bằng workflow `deploy.yml`, lưu ý memory `deploy-skip-ci-gotcha`): trên 224 chạy `hsk-rows.sql`, rồi nhập `--save` vào production bằng cách chạy script ở container web hoặc qua `DATABASE_URL` của 224; mở `limio.vn/admin/tien-do-hoc-lieu/cay?sach=english-idioms` và đối chiếu số: 1059 hạt nhân, 177 Lesson, 36 Book, 7 Collection. Báo thầy số liệu thật của bốn sách và danh sách chỗ lệch giữa sổ cái và web.

---

## Self-Review (đã chạy)

- **Phủ spec:** mô hình hạt nhân/thành phần/tầng/quan hệ (Task 1–5), sổ cái trong database (Task 6), xây trên `Profile` mà không đổi nó và chỉ đọc (Global Constraints, Task 7–8), bản đồ bốn sách có sẵn (Task 3–5), cây chỉ đọc có «có/thiếu» (Task 8), các lựa chọn mục 10b: danh sách English Idioms lấy từ đề cương và database chỉ để đo, báo lệch (Task 7), quan hệ chỉ nhập cái có dữ liệu (Task 3 và `gaps`), Collection tuỳ chọn và Book 36 ngoại lệ (Task 3). **Cố ý không có trong giai đoạn 1:** máy giao việc và máy lập kế hoạch (giai đoạn 2 và 3 của spec), luật chung trong công thức, cổng duyệt, nhập quan hệ bài ôn; mỗi cái cần kế hoạch riêng sau khi giai đoạn 1 chạy.
- **Khớp tên:** `Ledger`, `LedgerGroup`, `LedgerNucleus`, `LedgerPlacement`, `LedgerRelation`, `KINDS`, `kindOf`, `validateLedger`, `assertValid`, `saveLedger`, `loadLedger`, `coverageForLessons`, `idiomLessonMatch`, `loadTree` dùng nhất quán giữa các task.
- **Tỷ lệ:** kế hoạch dài hơn spec vì spec là tầm nhìn còn kế hoạch quyết tên tệp, chữ ký và giá trị thật; không có thân hàm.
- **Chưa xác minh:** số hạt nhân của Tiếng Anh 6 và HSK (task tự đo, test chỉ khẳng định tính chất, không con số), nguồn dữ liệu ngữ pháp HSK (ghi `gaps`).
