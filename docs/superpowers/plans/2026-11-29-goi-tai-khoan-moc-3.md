# Gói tài khoản — Mốc 3: trang Gói tài khoản, mua qua SePay, nhắc hết hạn

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Giảng viên xem gói của mình và mức đã dùng ở `/me/goi`, mua hoặc gia hạn gói cá nhân (Pro, Pro+) qua cổng SePay; được nhắc trước khi gói hết bằng email và bằng thanh báo trên trang; thông báo chạm hạn mức có nút "Nâng cấp gói" dẫn tới trang mua; Lily biết trang mới.

**Architecture:** Đơn mua gói đi chung bảng `Order` (`planPriceId`) và chung đường `settleGatewayPayment` (quyền chỉ cấp ở IPN). Nhánh mới trong `settleInTransaction` gọi `applyPlanPurchase` (core-lms `plans/purchase.ts`) trong cùng giao dịch. Ngày gói hết thực tế (`coverageEnd`, nối các thuê bao liền nhau) là một hàm thuần dùng chung cho thanh báo, email nhắc và trang gói.

**Tech Stack:** Prisma + PostgreSQL, Vitest, Next.js App Router, cổng SePay PG có sẵn (`apps/web/src/lib/sepayPg*.ts`).

**Spec:** `docs/tieu-chi/goi-tai-khoan.md` §5.4–5.7, AC2 (email nhắc), AC6, AC8. Luồng cổng: `docs/tieu-chi/thanh-toan-sepay-pg.md`.

## Global Constraints

- Làm thẳng trên `main`; commit từng task, **chỉ stage hunk của mình** (cây có ~190 tệp WIP của người dùng; không `git add -A`/`.`/`commit -a`). **Không push** (mốc 2 + 3 lên prod cùng lúc, người dùng duyệt push).
- `PLANS_ENABLED` tắt ⇒ không có trang gói (`notFound()`), không mục menu, không thanh báo, không email nhắc, checkout gói từ chối `plans_disabled`.
- Chỉ người giảng dạy (`getPlanSubjectKind = "teaching"`) mua được gói; chỉ gói `scope = individual`, `isPublic`, `active`, giá `active`. Gói tổ chức không bán trên trang.
- Quyền gói **chỉ** cấp ở IPN qua `settleGatewayPayment`; trang quay về chỉ chuyển hướng, không đổi `Order`/`Subscription`. IPN gửi lặp lại không gia hạn hai lần (chốt chống đua là lệnh lật đơn `pending/failed → paid` đã có).
- Đơn khoá giá lúc tạo: `Order.amountCents = PlanPrice.amountVnd`, `currency = "VND"`, `provider = "sepay_pg"`.
- **Ngày bắt đầu khi mua** (chốt 29/11/2026): `start = max(now, endsAt xa nhất của các thuê bao dùng thử còn hiệu lực phủ người mua — cá nhân hoặc của tổ chức)`. Cùng gói cá nhân đã mua còn hạn (hoặc bắt đầu sau) ⇒ **gia hạn dòng đó**: `endsAt = max(start, endsAt hiện tại) + kỳ`. Khác gói ⇒ dòng mới `source = "purchase"`, `orderId = order.id`, từ `start`. Kỳ: `month` = +1 tháng lịch giờ VN, `year` = +12 tháng (ngày 31 rơi về ngày cuối tháng).
- Mọi thao tác gói ghi `AuditLog` (`logAudit`) và sự kiện `plan.subscription.started|extended` trong cùng giao dịch; payload không tiền, tên, email.
- Email gửi qua `sendTemplatedEmail` (core-lms `email/templates.ts`); mẫu mới có fallback + seed (`packages/db/src/seed-email-templates.ts`). Gửi email không bao giờ làm hỏng giao dịch hay IPN.
- Chữ giao diện tiếng Việt, xưng thầy/cô, dùng `.text-h1..h4/.text-body/.text-meta`, `.banner-*`, `<EmptyState>`, `<DateTime>`, `formatPrice(amount, "VND")` (`apps/web/src/lib/formatPrice.ts`). Breakpoint theo CLAUDE.md §4.6 (bảng so sánh gói 1 cột ở mobile).
- Lily (CLAUDE.md §4.9): sửa `docs/hoc-lieu/huong-dan-limio/GIAO-DIEN.md` **trước**, rồi `teacherAssistantGuide.ts` (có `useCases`), `ASSISTANT_DESTINATIONS`; `teacherAssistantFreshness.test.ts` phải xanh, không nới test.

## Quyết định của người dựng (ghi lại để người dùng soát)

- Chỉ cổng `sepay_pg` cho gói (spec §5.6); chuyển khoản SePay (`provider = "sepay"`) không bán gói.
- Đơn gói được tính vào số liệu doanh thu tăng trưởng (`growth/eventSources.ts` đếm mọi `Order`) — đúng là doanh thu.
- Mua gói thấp hơn khi đang có gói cao hơn đã mua vẫn cho mua (dòng mới chạy song song, gộp MAX); trang mua chỉ đánh dấu "Đang dùng" ở gói hiện tại, không chặn.
- Email nhắc của gói tổ chức gửi cho mọi OrgAdmin của tổ chức; gói cá nhân gửi cho chủ gói. Không nhắc gói `free` (không có dòng).
- Thông báo 80% lượt vấn đáp: hiện thanh `.banner-info` ở trang đề vấn đáp của giảng viên khi `used ≥ 80% limit` (không email; chưa có bảng thông báo trong app).
- Lily: thêm `AssistantProvider` + `AssistantLauncher` vào `app/me/layout.tsx` khi vai đang dùng là giảng viên, để nút "Hỏi Lily" có ở `/me/goi`.
- Mục menu "Gói tài khoản" đặt cạnh "Token AI" trong khối "Phân tích và Báo cáo" của `InstructorLeftMenu` (chỗ duy nhất đang chứa trang tài khoản `/me/*`), ẩn khi tầng gói tắt.

## Review Focus

1. **Đơn gói ở IPN:** nhánh gói phải chạy **trước** dòng `if (!order.courseId) return { result: "order_not_found" }` (`orderPayment.ts:76`), không thì đơn lật `paid` mà không cấp gì và SePay không gửi lại. → test ở Task 1.
2. **Mua khi đang dùng thử:** gói mua bắt đầu 01/03/2027 00:00 giờ VN; thanh báo và email nhắc tính theo ngày phủ liên tục (`coverageEnd`), nên người đã mua tiếp không bị nhắc. → test ở Task 1 và Task 5.
3. **Gia hạn cộng dồn:** Pro còn 20 ngày, mua thêm Pro tháng ⇒ `endsAt` lùi đúng một tháng từ ngày hết cũ; IPN gửi lại ⇒ không cộng lần hai. → test ở Task 1.
4. **Ngày 31:** mua tháng ngày 31/01 giờ VN ⇒ hết 28/02 (hoặc 29/02 năm nhuận) cuối ngày giờ VN, không tràn sang tháng 3. → test ở Task 1.
5. **Tầng gói tắt (máy chủ trường):** `/me/goi` 404, menu không có mục, layout không truy vấn gói, cron nhắc trả `{ skipped: true }`, checkout gói 400 `plans_disabled`. → test ở Task 2, 4, 5.

---

## Bản đồ tệp

| Tệp | Trách nhiệm |
|---|---|
| `packages/core-lms/src/plans/coverage.ts` (mới) | `addVnMonths`, `coverageEnd` (hàm thuần) |
| `packages/core-lms/src/plans/purchase.ts` (mới) | `applyPlanPurchase(order, tx, now)`, `planPurchaseStart` |
| `packages/core-lms/src/learning/orderPayment.ts` | nhánh đơn gói trong `settleInTransaction` |
| `packages/core-lms/src/learning/purchaseEmail.ts` + `email/templates.ts` + seed | email xác nhận mua gói |
| `packages/core-lms/src/auth/profile.ts` | xuất đơn gói trong `exportProfile` |
| `apps/web/src/lib/sepayPgPayment.ts`, `api/orders/checkout/route.ts`, `api/payments/sepaypg/return/route.ts` | tạo đơn gói, quay về `/me/goi` |
| `apps/web/src/app/me/goi/page.tsx` (mới) + `PlanBuyButton.tsx` (mới) | trang Gói tài khoản |
| `apps/web/src/components/InstructorLeftMenu.tsx`, `app/me/layout.tsx`, `app/instructor/layout.tsx` | mục menu, Lily ở `/me`, thanh báo |
| `apps/web/src/components/PlanExpiryBanner.tsx` (mới) | thanh báo ≤ 30 ngày |
| `packages/core-lms/src/plans/reminders.ts` (mới) + `api/cron/plan-expiry-reminder/route.ts` + `docker/cron/crontab` | email nhắc 14 và 3 ngày |
| các uploader và trang dùng `planLimitMessage`/`describePlanLimit` | nút "Nâng cấp gói" |
| `GIAO-DIEN.md`, `teacherAssistantGuide.ts`, `teacherAssistant.ts` | Lily |

---

### Task 1: Lõi mua gói — `coverage.ts`, `purchase.ts`, nhánh IPN, xuất dữ liệu

**Files:** Create `packages/core-lms/src/plans/coverage.ts`, `packages/core-lms/src/plans/purchase.ts`, tests `packages/core-lms/src/plans/__tests__/coverage.test.ts`, `.../purchase.test.ts`; Modify `packages/core-lms/src/learning/orderPayment.ts` (`settleInTransaction` ~:47-91), `packages/core-lms/src/plans/index.ts`, `packages/core-lms/src/auth/profile.ts` (~:232-252, `exportProfile`) + test `packages/core-lms/src/auth/__tests__/exportPlanSubscriptions.test.ts`.

**Interfaces — Produces:**
```ts
export function addVnMonths(d: Date, months: number): Date;
// cộng tháng theo lịch giờ VN giữ giờ-phút; ngày vượt cuối tháng ⇒ ngày cuối tháng
export function coverageEnd(subs: { startsAt: Date; endsAt: Date }[], now: Date): Date | null;
// null khi không dòng nào phủ `now`; nối các dòng có startsAt <= mốc hiện tại (liền hoặc chồng), trả mốc xa nhất
export async function planPurchaseStart(userId: string, now: Date, db: DbClient): Promise<Date>;
// max(now, endsAt xa nhất của thuê bao dùng thử (`source = "trial"`) còn hiệu lực của người đó hoặc của User.organizationId)
export async function applyPlanPurchase(
  order: { id: string; userId: string; planPriceId: string },
  tx: DbClient,
  now?: Date,
): Promise<{ subscriptionId: string; kind: "started" | "extended"; startsAt: Date; endsAt: Date }>;
```
`applyPlanPurchase`: nạp `PlanPrice` + `Plan`; `start = planPurchaseStart`; tìm thuê bao **cá nhân** của người mua cùng `planId`, chưa huỷ, `endsAt > now`, `source = "purchase"`, lấy dòng `endsAt` xa nhất ⇒ có: `endsAt = addVnMonths(max(start, endsAt), kỳ)` + audit `plan.subscription.extended` + sự kiện `PlanSubscriptionExtended`; không có: tạo dòng `{ planId, userId, source: "purchase", startsAt: start, endsAt: addVnMonths(start, kỳ), orderId }` + audit `plan.subscription.purchased` + sự kiện `PlanSubscriptionStarted`. Dùng `subscriptionPayload`/`subjectOf` có sẵn ở `plans/admin.ts` (export nội bộ). Kỳ: `month` = 1, `year` = 12.

`settleInTransaction`: sau nhánh combo (~:72-75) và **trước** `if (!order.courseId)` thêm: `if (order.planPriceId) { await applyPlanPurchase({ id, userId, planPriceId }, tx); return { result: "paid", orderId: order.id }; }`.

`exportProfile`: thêm `planOrders: [{ id, planKey, period, amountVnd, status, createdAt, paidAt }]` (đơn có `planPriceId` của người dùng).

- [ ] **Step 1: Test hỏng.** `coverage.test.ts`: `addVnMonths(new Date("2027-01-30T17:00:00Z") /* 31/01 00:00 VN */, 1)` = `2027-02-27T17:00:00.000Z` (28/02 00:00 VN); `addVnMonths(x, 12)` qua năm đúng; `coverageEnd` nối [01/01–01/03) + [01/03–01/04) ⇒ 01/04; có khe hở ⇒ dừng ở dòng đầu; không dòng phủ `now` ⇒ `null`. `purchase.test.ts` (DB): (a) giảng viên Free mua Pro tháng qua `settleGatewayPayment` (đơn `sepay_pg` có `planPriceId`) ⇒ một `Subscription` purchase, `endsAt` = +1 tháng, sự kiện `plan.subscription.started`, đơn `paid`; (b) IPN lặp lại ⇒ không thêm dòng, `endsAt` không đổi; (c) Pro còn 20 ngày, mua thêm Pro tháng ⇒ cùng dòng, `endsAt` = cũ + 1 tháng, sự kiện `extended`; (d) đang dùng thử (`TRIAL_ENDS_AT`) mua Pro ⇒ `startsAt` = `2027-02-28T17:00:00.000Z`; (e) đang dùng thử của tổ chức ⇒ cũng bắt đầu từ ngày hết dùng thử; (f) đơn gói có số tiền lệch ⇒ `amount_mismatch`, không dòng. Export: có `planOrders` không chứa email người khác.
- [ ] **Step 2:** `pnpm exec vitest run src/plans src/auth/__tests__/exportPlanSubscriptions.test.ts` (từ `packages/core-lms`) ⇒ FAIL.
- [ ] **Step 3:** Cài; ⇒ PASS; chạy thêm `src/learning` ⇒ PASS (đường khoá học, combo, chuyển khoản không đổi).
- [ ] **Step 4: Commit** `feat(plans): cấp gói khi IPN báo đơn mua gói đã trả`.

### Task 2: Tạo đơn gói, trang quay về, email xác nhận

**Files:** `apps/web/src/lib/sepayPgPayment.ts` (`createSepayPgPayment` ~:34; mã lỗi union ~:5-13), `apps/web/src/app/api/orders/checkout/route.ts` (nhánh `sepay_pg` ~:28-46), `apps/web/src/app/api/payments/sepaypg/return/route.ts` (~:12-31), `packages/core-lms/src/learning/purchaseEmail.ts` (`sendOrderConfirmationEmail` ~:49), `packages/core-lms/src/email/templates.ts` (`TemplateKey` ~:26-48, `FALLBACKS` ~:156), `packages/db/src/seed-email-templates.ts`.

Quy tắc:
- Body checkout `{ planPriceId, provider: "sepay_pg" }`. `createSepayPgPayment({ userId, planPriceId, origin })`: `plansEnabled()` tắt ⇒ lỗi `plans_disabled`; người mua không phải `"teaching"` ⇒ `plan_not_purchasable`; giá không tồn tại/không `active`, gói không `active`/không `isPublic`/không `individual` ⇒ `plan_price_not_found`. Đơn `{ planPriceId, courseId: null, bundleId: null, amountCents: amountVnd, currency: "VND" }`; mô tả không dấu `Thanh toan goi <Tên gói không dấu> <thang|nam>`. Map mã lỗi: `plans_disabled`/`plan_not_purchasable`/`plan_price_not_found` ⇒ 400, chưa cấu hình ⇒ 503 như cũ.
- Trang quay về: đơn có `planPriceId` ⇒ thành công `/me/goi?paid=1`, lỗi/huỷ `/me/goi?cancelled=1`.
- Email: mẫu mới `plan.purchase_confirmation` (biến `planName`, `periodLabel` "1 tháng"/"1 năm", `amount`, `startsAt`, `endsAt` (ngày giờ VN), `actionUrl` = `<baseUrl>/me/goi`); `sendOrderConfirmationEmail` dùng mẫu này khi đơn có `planPriceId` (ngày lấy từ `Subscription` vừa tạo/gia hạn của người mua cùng gói). Tiêu đề: "Limio đã nhận thanh toán gói {{planName}}".

- [ ] **Step 1: Test** (web, mock như các test route có sẵn): checkout gói khi tắt tầng gói ⇒ 400 `plans_disabled`; học viên ⇒ 400 `plan_not_purchasable`; giá ẩn ⇒ 400 `plan_price_not_found`; hợp lệ ⇒ 200 `{ checkout: { orderId, url, fields } }` và đơn có `planPriceId`, `amountCents = 99000`. Trang quay về: đơn gói ⇒ chuyển `/me/goi?paid=1`. core-lms: email gói chọn đúng mẫu (mock `sendTemplatedEmail`).
- [ ] **Step 2:** FAIL ⇒ cài ⇒ PASS; typecheck web + core-lms.
- [ ] **Step 3: Commit** `feat(plans): tạo đơn mua gói qua SePay và email xác nhận`.

### Task 3: Trang `/me/goi`

**Files:** Create `apps/web/src/app/me/goi/page.tsx` (server, `dynamic = "force-dynamic"`), `apps/web/src/app/me/goi/PlanBuyButton.tsx` (client, theo khuôn `apps/web/src/app/combo/[slug]/BundleBuyButton.tsx` + `submitCheckoutForm`), `apps/web/src/lib/planPage.ts` (mới, hàm thuần dựng dữ liệu hiển thị) + test.

Nội dung trang (thứ tự):
1. Tiêu đề "Gói tài khoản".
2. `?paid=1` ⇒ `.banner-success` "Limio đã nhận thanh toán. Gói mới sẽ hiện ở đây sau vài giây; nếu chưa thấy, thầy/cô tải lại trang."; `?cancelled=1` ⇒ `.banner-info` "Thanh toán chưa hoàn tất. Thầy/cô có thể thử lại bất cứ lúc nào.".
3. **Gói đang dùng**: tên gói đứng tên (`getEffectivePlan`), nguồn ("Gói cá nhân" / "Gói do {tên tổ chức} cung cấp"), "Hết hạn: {ngày}" theo `coverageEnd`; không có gói ⇒ "Miễn phí". Gói sau đó đã mua mà chưa bắt đầu ⇒ dòng "Gói {tên} bắt đầu từ {ngày}".
4. **Mức đã dùng tháng này**: vấn đáp AI (`checkUsageQuota(..., "ai_oral.monthly_attempts", { increment: 0 })`), dung lượng (`storage.mb`), mỗi dòng "đã dùng / hạn mức" + thanh tiến độ; nguồn tổ chức thì ghi "(quỹ chung của {tổ chức})". Token AI: dẫn link "Xem ở trang Token AI" tới `/me/ai-tokens` (không tính lại).
5. **Bảng so sánh** các gói `isPublic` (`free`, `pro`, `pro_plus`) theo `sortOrder`: tên, giá mỗi kỳ (`formatPrice`), các hạn mức chính (phản hồi mỗi hoạt động, người mỗi phòng Gameshow, thí sinh mỗi ca, lượt vấn đáp AI/tháng, token AI/tháng, dung lượng) đọc từ `Plan.entitlements` (nhãn tái dùng `LIMIT_LABELS` ở `apps/web/src/lib/planAdminUi.ts`); gói đang dùng có nhãn chữ "Đang dùng" (không pill). Mỗi giá `active` một nút `PlanBuyButton` "Mua {kỳ}" / "Gia hạn {kỳ}" (gia hạn khi đang có cùng gói đã mua). Đang dùng thử ⇒ dòng `.text-meta` "Gói mua bây giờ sẽ bắt đầu khi hết dùng thử ({ngày})." ngay trên bảng. Cổng chưa cấu hình (`getSepayPgConfig() === null`) ⇒ không nút, `.text-meta` "Thanh toán trực tuyến chưa mở. Thầy/cô liên hệ Limio để nâng cấp.".
6. Mobile 1 cột, `md:` bảng 3 cột.

Truy cập: chưa đăng nhập ⇒ `redirect("/signin?next=/me/goi")`; `plansEnabled()` tắt ⇒ `notFound()`; người không phải `"teaching"` ⇒ `notFound()`.

`PlanBuyButton`: POST `/api/orders/checkout` `{ planPriceId, provider: "sepay_pg" }` ⇒ `submitCheckoutForm`; lỗi ⇒ câu tiếng Việt ngay dưới nút.

- [ ] **Step 1: Test** `planPage.test.ts` cho hàm thuần (danh sách dòng bảng so sánh từ plans + gói hiện tại; nhãn "Đang dùng"; nút "Gia hạn" khi đang có cùng gói đã mua; câu dùng thử có ngày).
- [ ] **Step 2:** FAIL ⇒ cài ⇒ PASS; typecheck web.
- [ ] **Step 3: Commit** `feat(plans): trang Gói tài khoản cho giảng viên`.

### Task 4: Menu, Lily ở `/me`, nút "Nâng cấp gói", cảnh báo 80% vấn đáp

**Files:** `apps/web/src/components/InstructorLeftMenu.tsx` (khối "Phân tích và Báo cáo" ~:295-313: thêm `{ label: "Gói tài khoản", href: "/me/goi", icon: … }` và `"/me/goi"` vào `matchPrefixes`; ẩn khi tầng gói tắt — truyền cờ `plansEnabled` từ server layout xuống như các cờ menu khác, xem cách `vanDapOnly`/`researcherOnly` được lọc), `apps/web/src/app/instructor/layout.tsx`, `apps/web/src/app/me/layout.tsx` (truyền cờ; thêm `AssistantProvider`/`AssistantLauncher` khi vai đang dùng là giảng viên, theo đúng cách `instructor/layout.tsx` gắn), `apps/web/src/components/ui/PlanLimitNotice.tsx` (đã có link), các client hiện chữ hạn mức không có link (danh sách ở dưới), `apps/web/src/app/instructor/courses/[id]/exams/[examId]/page.tsx` (~:116, ~:319: thêm `.banner-info` "Thầy/cô đã dùng {used}/{limit} lượt vấn đáp AI của gói tháng này." khi `used ≥ 0,8 × limit` và còn lượt).

Nút "Nâng cấp gói": nơi lỗi hiện **trong trang** (setError/vùng lỗi) ⇒ hiện thêm link "Nâng cấp gói" tới `/me/goi` khi `source === "individual"`; nơi lỗi là toast ⇒ nếu thư viện toast hỗ trợ `action` thì thêm action "Nâng cấp gói" (điều hướng `/me/goi`), không thì giữ chữ. Tạo một helper dùng chung (vd `planLimitAction(body)` trả `{ message, upgradeHref?: "/me/goi" }`) trong `apps/web/src/lib/planLimit.ts` thay cho dò tiền tố "Thầy/cô" ở `MotifPicker.tsx:162`, `Whiteboard.tsx`, `ResourceEditor.tsx`, `SourceStep.tsx`. Danh sách client: `OralSessionControl.tsx:80`, `OrgMembersClient.tsx:44` (nguồn tổ chức ⇒ không link), `Whiteboard.tsx:133`, `InteractiveBoard.tsx:431`, `PptxImportFlow.tsx:170`, `BrandDialog.tsx:95`, `LiveDeckEditor.tsx:614`, `ResourceEditor.tsx:95`, `MotifPicker.tsx:162,198`, `CourseCoverUpload.tsx:36`, `LessonFileUploadPanel.tsx:67`, `AddContentItemForm.tsx:251,270,1731,1804,1889,2004,2119,2207`, `SourceStep.tsx:70`, `ImportQuestionsModal.tsx:321`, `OralMaterialsPanel.tsx:364`, `PassageEditor.tsx:163,221,236`, `EssayAudioField.tsx:61`, `van-dap/[id]/MaterialsPanel.tsx:46`, `RichTextEditor.tsx:80`, `uploadLessonAudio.ts:30`.

- [ ] **Step 1: Test**: `planLimit.test.ts` cho helper mới (individual ⇒ có `upgradeHref`; organization ⇒ không; body không phải lỗi hạn mức ⇒ `null`); test menu (`visibleInstructorMenu…` hoặc tương đương nếu có, không thì test hàm lọc mới): tầng gói tắt ⇒ không có mục "Gói tài khoản".
- [ ] **Step 2:** FAIL ⇒ cài ⇒ PASS; typecheck web.
- [ ] **Step 3: Commit** `feat(plans): mục Gói tài khoản trong menu, nút Nâng cấp gói khi chạm hạn mức`.

### Task 5: Thanh báo sắp hết hạn và email nhắc

**Files:** Create `apps/web/src/components/PlanExpiryBanner.tsx` (server component), `packages/core-lms/src/plans/reminders.ts`, `apps/web/src/app/api/cron/plan-expiry-reminder/route.ts` (khuôn `api/cron/enrollment-access-reminder/route.ts`), tests; Modify `apps/web/src/app/instructor/layout.tsx` (~:132, trên `InstructorContentFrame`), `apps/web/src/app/me/layout.tsx`, `packages/shared-types/src/events.ts` (thêm `PlanSubscriptionReminderSent: "plan.subscription.reminder_sent"` + payload `{ subscriptionId, planKey, daysBefore: 14 | 3 }`), `packages/core-lms/src/email/templates.ts` + seed (mẫu `plan.expiring`), `docker/cron/crontab` (`20 0 * * *  /usr/local/bin/run.sh plan-expiry-reminder`, có chú thích).

Quy tắc:
- Thanh báo: chỉ người giảng dạy, tầng gói bật; `coverageEnd` của mọi thuê bao (cá nhân + tổ chức) phủ hôm nay; còn ≤ 30 ngày ⇒ `.banner-warning` "Gói {tên gói đứng tên} của thầy/cô còn {n} ngày." + link "Xem gói" tới `/me/goi`. `n` = số ngày lịch giờ VN tới `coverageEnd` (làm tròn lên). Không gói ⇒ không hiện.
- Email nhắc (`sendPlanExpiryReminders(db, now)` ⇒ `{ sent, skipped? }`): tầng gói tắt ⇒ `{ sent: 0, skipped: true }`. Với mỗi thuê bao chưa huỷ đang hiệu lực, chủ thể (người hoặc tổ chức) có `coverageEnd` rơi vào `(now, now + 14 ngày]` ⇒ mốc 14; `(now, now + 3 ngày]` ⇒ mốc 3 (mốc 3 thắng nếu cả hai). Chỉ nhắc thuê bao có `endsAt = coverageEnd` của chủ thể (dòng cuối chuỗi). Người nhận: gói cá nhân ⇒ chủ gói; gói tổ chức ⇒ mọi OrgAdmin. Chống gửi lặp: `emitEvent(..., PlanSubscriptionReminderSent, …, { eventKey: "plan.subscription.reminder:<subId>:<14|3>" })`, gửi trước, chỉ ghi sự kiện khi `delivered || loggedOnly` (như `sendAccessExpiryReminders` ở `courseAccess.ts:274`); sự kiện đã có ⇒ bỏ qua. Mẫu `plan.expiring`: biến `planName`, `daysLeft`, `endsAt`, `actionUrl` (`/me/goi`; gói tổ chức ⇒ câu "Thầy/cô liên hệ Limio để gia hạn gói của tổ chức." và không link mua).

- [ ] **Step 1: Test** core-lms `reminders.test.ts` (mock `sendTemplatedEmail`): gói còn 14 ngày ⇒ 1 email; chạy hai lần cùng ngày ⇒ vẫn 1; còn 3 ngày ⇒ email mốc 3; đã mua gói nối tiếp ⇒ không nhắc dòng cũ; gói tổ chức ⇒ gửi OrgAdmin; tầng gói tắt ⇒ `skipped`. Web: hàm thuần số ngày còn lại (`daysLeftVn(end, now)`) + quyết định hiện thanh báo.
- [ ] **Step 2:** FAIL ⇒ cài ⇒ PASS; typecheck.
- [ ] **Step 3: Commit** `feat(plans): thanh báo và email nhắc khi gói sắp hết hạn`.

### Task 6: Lily biết trang Gói tài khoản

**Files:** `docs/hoc-lieu/huong-dan-limio/GIAO-DIEN.md` (mục mới `## 19. Gói tài khoản (mới 2026-11-29, \`/me/goi\`)` + bổ sung §1 menu), `apps/web/src/lib/teacherAssistantGuide.ts` (mục mới `plans` với `keywords` "gói", "nâng cấp", "hạn mức", "dung lượng", "lượt vấn đáp", "gia hạn", "dùng thử", `destinationIds: ["plans"]`, `body` ghi đúng nhãn trên màn hình trong ngoặc kép — "Gói tài khoản", "Nâng cấp gói", "Xem gói", "Mua …"/"Gia hạn …" viết bằng `...` cho phần đổi —, ≥ 2 `useCases` xưng thầy/cô), `ASSISTANT_LIMITS` (thêm: chưa tự gia hạn định kỳ; không hoàn tiền phần còn lại khi đổi gói; gói tổ chức không mua trên trang), `apps/web/src/lib/teacherAssistant.ts` (`ASSISTANT_DESTINATIONS` thêm `{ id: "plans", label: "Gói tài khoản", description: …, href: "/me/goi", icon: … }`; icon mới thì thêm vào union và `components/assistant/icons.ts`), `apps/web/src/lib/assistantSuggestions.ts` (nhóm cho `/me/goi`, câu hỏi trả lời được từ hướng dẫn).

- [ ] **Step 1:** Viết `GIAO-DIEN.md` theo đúng trang đã dựng (đối chiếu mã Task 3–5).
- [ ] **Step 2:** Hướng dẫn + điểm đến + gợi ý; chạy `pnpm exec vitest run src/lib/teacherAssistantFreshness.test.ts src/lib/assistantSuggestions.test.ts` (và test guard nếu có) từ `apps/web` ⇒ PASS.
- [ ] **Step 3: Commit** `feat(assistant): Lily hướng dẫn trang Gói tài khoản`.

### Task 7: Soát cuối

- [ ] Toàn bộ test core-lms, core-feedback, web; typecheck web; `pnpm lint` (lỗi có sẵn ghi lại).
- [ ] Mở `/me/goi` trên dev bằng một tài khoản giảng viên (dev có `PLANS_ENABLED=1`), chụp màn hình desktop + mobile; kiểm thanh báo bằng một thuê bao thử còn 10 ngày trên dev DB (xoá sau).
- [ ] Cập nhật spec §8 và memory.

## Lên prod (mốc 2 + 3 cùng lúc — người dùng duyệt push)

1. Trên 224: `pnpm backfill:stored-files` rồi đối chiếu với `du -sh` uploads (sổ 1,15 GB / thực ~9 GB ngày 17/10).
2. Push `main` ⇒ CI deploy 224 + AWS; migration `20261128200000`, `20261128210000` chạy; seed mẫu email mới (`seed:email-templates` có trong bước migrate? kiểm `Dockerfile`, không có thì chạy tay).
3. Kiểm: `/me/goi` của một giảng viên dùng thử; đơn Pro tháng thật 99.000 ₫ chạy đầu-cuối (người dùng tự trả), gói bắt đầu 01/03/2027.
