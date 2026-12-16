# Khung phòng thi cho Thi thử và Luyện đề — kế hoạch làm

> **Cho người thực hiện:** dùng superpowers:executing-plans (hoặc subagent-driven-development) làm từng task; mỗi bước có hộp kiểm.

**Mục tiêu:** Thi thử (`ExamPlayer` khi có `mock`) và Luyện đề (`PracticePlayer`) có cùng khung phòng thi: cột trái số câu nhóm theo đoạn, ★ đánh dấu, cỡ chữ ba mức, ngăn kéo ở màn hẹp.

**Kiến trúc:** logic thuần (nhóm câu, ★, cỡ chữ, điều kiện bật khung) nằm ở `lib/`, có test; hai thành phần trình bày mới `QuestionRail` và `ExamRoomFrame` chỉ nhận props; hai trình thi chỉ **bọc** phần cũ bằng khung. Máy chủ không đổi.

**Tech:** Next.js 14, React, Tailwind, vitest (môi trường node: test bằng `renderToStaticMarkup` và hàm thuần, không có jsdom).

**Thiết kế:** `docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md` (AC1–AC9).

## Ràng buộc chung

- Thi thật, phiếu khảo sát (`survey`), bản thử của giáo viên (`preview`) giữ **nguyên giao diện cũ**.
- ★ và cỡ chữ chỉ ở trình duyệt (`localStorage`), không request, không event; `localStorage` lỗi/chặn thì trình thi vẫn chạy.
- Không đổi API, schema, chấm điểm, đồng hồ, khoá phần, nghe một lần.
- Giao diện theo §4.6 CLAUDE.md: dưới `lg` cột trái thành ngăn kéo; dùng token màu của Limio, không màu/logo của trang tham khảo.
- Nhãn tiếng Việt: "Cỡ chữ", "Lớn / Vừa / Nhỏ", "Số câu", "Đánh dấu câu n".

## Rà soát trước (Review Focus)

- `localStorage` ném lỗi (chế độ riêng tư) hoặc chứa JSON hỏng → mặc định Vừa, không ★, không crash (task 1).
- Đề chỉ có câu độc lập, hoặc một đoạn dài mang cả phần (đề HSK 2.0 nhập) → rail vẫn có ít nhất một nhóm, không nhóm rỗng (task 2).
- Câu đã đánh dấu nhưng chưa trả lời vẫn hiện "chưa trả lời" song song với "đã đánh dấu" (task 2).
- Đề không `mock` / có `survey` / có `preview` → không bật khung (task 3).
- Ngăn kéo đóng sau khi chọn câu; không cuộn ngang ở 400 px (task 6, xem bằng mắt).

## Cấu trúc tệp

| Tệp | Việc |
|---|---|
| `apps/web/src/lib/examRoomPrefs.ts` (+ test) | ★ và cỡ chữ: đọc/ghi `Storage` truyền vào, hàm thuần |
| `apps/web/src/lib/examRoomFrame.ts` (+ test) | `shouldUseRoomFrame`; `groupRailItems`; `railItemLabel` |
| `apps/web/src/components/exam/useExamRoomPrefs.ts` | hook mỏng bọc `examRoomPrefs` với `window.localStorage` |
| `apps/web/src/components/exam/QuestionRail.tsx` (+ test) | cột số câu nhóm theo đoạn |
| `apps/web/src/components/exam/ExamRoomFrame.tsx` (+ test) | bố cục hai cột + ngăn kéo + chọn cỡ chữ |
| `apps/web/src/components/exam/FlagButton.tsx` (+ test) | nút ★ |
| `apps/web/src/components/exam/SubmitReviewModal.tsx` | thêm `flaggedIds` (liệt kê câu đã đánh dấu) |
| `apps/web/src/components/ExamPlayer.tsx` | bọc khung khi `shouldUseRoomFrame` |
| `apps/web/src/components/exam/PracticePlayer.tsx` | thay thanh `nav` bước bằng khung + rail |
| `docs/LANG-languages-AC.md` | tick G5a.13 |

---

### Task 1: ★ và cỡ chữ (hàm thuần)

**Files:** Create `apps/web/src/lib/examRoomPrefs.ts`, `apps/web/src/lib/examRoomPrefs.test.ts`.

**Interfaces — Produces:**
```ts
export type RoomFontSize = "sm" | "md" | "lg";
export const ROOM_FONT_SIZES: readonly RoomFontSize[];                 // ["sm","md","lg"]
export const ROOM_FONT_LABEL: Record<RoomFontSize, string>;            // Nhỏ / Vừa / Lớn
export const ROOM_FONT_CLASS: Record<RoomFontSize, string>;            // lớp Tailwind cho vùng nội dung
export type StorageLike = Pick<Storage, "getItem" | "setItem">;
export function readFontSize(s: StorageLike | null): RoomFontSize;     // lỗi/lạ → "md"
export function writeFontSize(s: StorageLike | null, v: RoomFontSize): void; // khoá "exam-room-font"
export function readFlags(s: StorageLike | null, attemptKey: string): Set<string>; // khoá `exam-room-flags:${attemptKey}`
export function writeFlags(s: StorageLike | null, attemptKey: string, flags: Set<string>): void;
export function toggleFlag(flags: Set<string>, questionId: string): Set<string>;   // trả bản mới, không sửa bản cũ
```

- [ ] **Step 1: Test (đỏ)** — `readFontSize` trả `"md"` khi storage `null`, khi `getItem` ném lỗi, khi giá trị `"xl"`; ghi `"lg"` rồi đọc lại được `"lg"`. `readFlags` với JSON hỏng `"{"` và với giá trị không phải mảng chuỗi (`[1,{}]`) trả tập rỗng/chỉ chuỗi; `writeFlags` không ném khi `setItem` ném; `toggleFlag` thêm rồi bỏ, không sửa tập gốc.
- [ ] **Step 2:** chạy `pnpm --filter @feedbackme/web exec vitest run src/lib/examRoomPrefs.test.ts` → FAIL (chưa có tệp).
- [ ] **Step 3:** viết `examRoomPrefs.ts` (mọi đọc/ghi bọc `try/catch`; `ROOM_FONT_CLASS`: sm `text-sm`, md `text-base`, lg `text-lg`).
- [ ] **Step 4:** chạy lại → PASS.
- [ ] **Step 5:** commit `feat(exam): ★ và cỡ chữ của phòng thi (G5a.13)`.

### Task 2: Nhóm câu cho rail và điều kiện bật khung

**Files:** Create `apps/web/src/lib/examRoomFrame.ts`, `apps/web/src/lib/examRoomFrame.test.ts`.

**Interfaces — Produces:**
```ts
export interface RailItem {
  questionId: string; displayNumber: number;
  group: string; groupLabel: string;
  answered: boolean; active: boolean; flagged: boolean;
}
export interface RailGroup { key: string; label: string; items: RailItem[] }
export function shouldUseRoomFrame(p: { mock?: unknown; preview?: boolean; survey?: boolean }): boolean; // true ⇔ có mock, không preview, không survey
export function groupRailItems(items: RailItem[]): RailGroup[];   // giữ thứ tự xuất hiện; không có nhóm rỗng
export function railItemLabel(it: Pick<RailItem, "displayNumber" | "answered" | "flagged" | "active">): string;
// ví dụ: "Câu 7 — đã trả lời, đã đánh dấu, đang làm"; "Câu 3 — chưa trả lời"
```

- [ ] **Step 1: Test (đỏ)** — `shouldUseRoomFrame({})`, `({mock:{}, preview:true})`, `({mock:{}, survey:true})` đều `false`; `({mock:{}})` `true`. `groupRailItems([])` → `[]`; ba mục hai nhóm giữ thứ tự và nhãn; một nhóm duy nhất cho đề một đoạn 30 câu. `railItemLabel` nói đủ ba trạng thái bằng chữ; câu đã đánh dấu nhưng chưa trả lời có cả "chưa trả lời" và "đã đánh dấu".
- [ ] **Step 2:** chạy file test → FAIL.
- [ ] **Step 3:** viết `examRoomFrame.ts` (gom bằng `Map` theo `group`).
- [ ] **Step 4:** chạy → PASS.
- [ ] **Step 5:** commit `feat(exam): nhóm câu và điều kiện bật khung phòng thi`.

### Task 3: Thành phần `QuestionRail`, `FlagButton`, `ExamRoomFrame`, hook

**Files:** Create `components/exam/QuestionRail.tsx`, `FlagButton.tsx`, `ExamRoomFrame.tsx`, `useExamRoomPrefs.ts` và ba tệp `*.test.tsx` (trong `apps/web/src/components/exam/`).

**Interfaces — Consumes:** `RailItem`, `groupRailItems`, `railItemLabel` (task 2); `RoomFontSize`, `ROOM_FONT_*`, `readFlags`… (task 1).
**Produces:**
```tsx
export default function QuestionRail(p: { items: RailItem[]; onJump: (questionId: string) => void; onAfterJump?: () => void }): JSX.Element;
export default function FlagButton(p: { n: number; flagged: boolean; onToggle: () => void }): JSX.Element; // aria-label "Đánh dấu câu n" / "Bỏ đánh dấu câu n", aria-pressed
export default function ExamRoomFrame(p: {
  rail: (close: () => void) => ReactNode;   // nội dung cột trái; nhận hàm đóng ngăn kéo
  top: ReactNode;                           // thanh đầu hiện có (MockHeader hoặc tiêu đề luyện đề)
  fontSize: RoomFontSize; onFontSize: (v: RoomFontSize) => void;
  children: ReactNode;
}): JSX.Element;
export function useExamRoomPrefs(attemptKey: string): { flags: Set<string>; toggle: (id: string) => void; fontSize: RoomFontSize; setFontSize: (v: RoomFontSize) => void };
```

- [ ] **Step 1: Test (đỏ)** — `QuestionRail`: mỗi câu là `<button>` có `aria-label` từ `railItemLabel`; có tiêu đề nhóm; câu đang làm có `aria-current="true"`; đề rỗng không ném lỗi. `FlagButton`: `aria-pressed` đúng và nhãn đổi theo `flagged`. `ExamRoomFrame`: markup có `<aside>` chứa rail, nút "Số câu" cho màn hẹp, ba lựa chọn "Lớn", "Vừa", "Nhỏ" với `aria-pressed` ở mức đang chọn, lớp `ROOM_FONT_CLASS[fontSize]` nằm ở vùng `children`.
- [ ] **Step 2:** chạy ba file test → FAIL.
- [ ] **Step 3:** viết các thành phần. `ExamRoomFrame`: lưới `lg:grid-cols-[16rem_1fr]`; `aside` `hidden lg:block` + ngăn kéo (`fixed inset-y-0 left-0 z-40`) mở bằng nút "Số câu" (`lg:hidden`), đóng khi bấm nền hoặc khi `rail` gọi `close`. `useExamRoomPrefs`: `useState` khởi tạo từ `window.localStorage` trong `useEffect` (tránh lệch SSR), ghi qua `writeFlags`/`writeFontSize`.
- [ ] **Step 4:** chạy lại → PASS.
- [ ] **Step 5:** commit `feat(exam): QuestionRail, FlagButton, ExamRoomFrame cho phòng thi (G5a.13)`.

### Task 4: Gắn vào Thi thử (`ExamPlayer`)

**Files:** Modify `apps/web/src/components/ExamPlayer.tsx` (khối `paletteItems`, `return`), `apps/web/src/components/exam/SubmitReviewModal.tsx`; Test `components/exam/SubmitReviewModal.test.tsx`.

**Interfaces — Consumes:** task 2–3. **Produces:** `SubmitReviewModal` nhận thêm `flaggedIds?: ReadonlySet<string>` và hiện "n câu đã đánh dấu: số…, số…" khi có.

- [ ] **Step 1: Test (đỏ)** — `SubmitReviewModal` mở với `flaggedIds` có hai câu → markup chứa "2 câu đã đánh dấu"; không truyền `flaggedIds` → markup y như cũ (không có chữ "đã đánh dấu").
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** sửa `SubmitReviewModal` (chỉ thêm đoạn trên, không đổi phần còn lại). Trong `ExamPlayer`: `const useFrame = shouldUseRoomFrame(props)`; `useExamRoomPrefs(props.attemptId)`; `paletteItems` thêm `flagged: flags.has(qid)`; `renderQuestion` đưa `<FlagButton>` vào `right` của `QuestionNumber` khi `useFrame`; khi `useFrame` thì bọc `{renderStep(...)}`+`StepNav` trong `ExamRoomFrame` với `top` = `MockHeader` hiện có và `rail` = `QuestionRail`, **bỏ** `QuestionPalette` ngang; khi không `useFrame` thì JSX như cũ từng chữ. Truyền `flaggedIds={flags}` cho cả hai `SubmitReviewModal`.
- [ ] **Step 4:** `pnpm --filter @feedbackme/web exec vitest run src/components` → PASS; `pnpm --filter @feedbackme/web exec tsc --noEmit` sạch.
- [ ] **Step 5:** commit `feat(exam): phòng thi thử dùng khung phòng thi mới`.

### Task 5: Gắn vào Luyện đề (`PracticePlayer`)

**Files:** Modify `apps/web/src/components/exam/PracticePlayer.tsx`.

- [ ] **Step 1: Test (đỏ)** — thêm hàm thuần `practiceRailItems(questions, steps-like, answers, stepIdx, flags): RailItem[]` vào `examRoomFrame.ts` (nhóm = `passageId` nếu có, ngược lại `sectionTitle`; `active` = câu thuộc bước đang mở) với test: hai đoạn + một câu độc lập → ba nhóm đúng thứ tự, `answered`/`flagged`/`active` đúng.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** viết hàm; trong `PracticePlayer` bọc nội dung bằng `ExamRoomFrame` (`top` = tiêu đề "Luyện đề" + tiến độ + đồng hồ tuỳ chọn + "Kết thúc buổi luyện" hiện có), `rail` = `QuestionRail` (bấm số → `setStepIdx` tới bước chứa câu + cuộn tới `#pq-<id>`), thay thanh `nav aria-label="Các câu"` bằng rail; thêm `FlagButton` vào `QuestionNumber.right`; khoá ★ là `practice-${sessionId}`.
- [ ] **Step 4:** chạy vitest cả `src/` và `tsc --noEmit` → PASS/sạch.
- [ ] **Step 5:** commit `feat(exam): luyện đề dùng khung phòng thi mới`.

### Task 6: Chạy thử trên dev, ghi lại

**Files:** Modify `docs/LANG-languages-AC.md` (G5a.13), `docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md` (mục kết quả).

- [ ] **Step 1:** bật dev server (`preview_start` "web"), đăng nhập tài khoản học viên dev, mở một đề thi thử và một lượt luyện đề (đề mẫu `scripts/seed-mock-exam.ts` nếu cần dựng).
- [ ] **Step 2:** kiểm bằng mắt ở 1280 px và 400 px: rail theo nhóm, bấm số nhảy câu, ★ giữ sau tải lại, đổi cỡ chữ giữ sau tải lại, ngăn kéo đóng sau khi chọn, không cuộn ngang; thi thật (đề thường) vẫn khung cũ. Chụp ảnh.
- [ ] **Step 3:** ghi kết quả (đạt/không) vào hai tài liệu, tick G5a.13; commit `docs(exam): ghi kết quả khung phòng thi (G5a.13)`.
