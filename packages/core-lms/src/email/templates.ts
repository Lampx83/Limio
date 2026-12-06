/**
 * Email template engine — admin-editable templates with org override
 * and hard-coded fallback.
 *
 * Lookup precedence:
 *   1. Per-organization row    (organizationId = orgId, enabled=true)
 *   2. Global default row      (organizationId = null,  enabled=true)
 *   3. Hard-coded fallback     (FALLBACKS map below)
 *
 * Render: Handlebars with safe defaults — missing variables become "".
 *         Nội dung (fragment) được bọc khung thương hiệu bằng wrapEmail(), trừ khi
 *         admin đã dán nguyên một tài liệu HTML hoàn chỉnh (có thẻ <html>).
 * Send:   delegates to sendEmail() and returns SendResult.
 */

import Handlebars from "handlebars";
import { prisma } from "@feedbackme/db";
import { sendEmail, type SendResult } from "./sender";
import { wrapEmail } from "./layout";
import { emailize } from "./emailize";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TemplateKey =
  | "auth.verify_email"
  | "auth.password_reset"
  | "exam.access_code"
  | "exam.proctor_invite"
  | "exam.proctor_invite_bulk"
  | "exam.instructor_invite_bulk"
  | "cohort.instructor_invite"
  | "course.co_instructor_invite"
  | "org.member_invite"
  | "course.welcome"
  | "instructor.application_approved"
  | "instructor.application_rejected"
  | "course.access_expiring"
  | "flashcard.review_due"
  | "flashcard.review_due_en"
  | "order.confirmation"
  | "plan.purchase_confirmation"
  | "plan.expiring"
  | "course.activated"
  | "exam.grade_published"
  | "exam.deadline_reminder"
  | "gamification.level_up"
  | "gamification.badge_earned"
  | "notification.weekly_digest"
  | "class.meeting_summary"
  | "class.student_note";

export type RenderedTemplate = {
  subject: string;
  html: string;
  text: string;
  source: "org" | "global" | "fallback";
};

export type SendTemplatedEmailInput = {
  key: TemplateKey;
  to: string;
  variables: Record<string, string | number | null | undefined>;
  organizationId?: string | null;
};

// ---------------------------------------------------------------------------
// Handlebars engine
// ---------------------------------------------------------------------------

Handlebars.registerHelper("helperMissing", () => "");
const compileCache = new Map<string, HandlebarsTemplateDelegate>();

const compilePlainCache = new Map<string, HandlebarsTemplateDelegate>();

function compile(source: string, noEscape = false): HandlebarsTemplateDelegate {
  const cache = noEscape ? compilePlainCache : compileCache;
  let fn = cache.get(source);
  if (!fn) {
    fn = Handlebars.compile(source, { noEscape });
    cache.set(source, fn);
  }
  return fn;
}

function normalizeVars(
  vars: Record<string, string | number | null | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) {
    out[k] = v == null ? "" : String(v);
  }
  return out;
}

export function renderField(template: string, vars: Record<string, string>): string {
  try {
    return compile(template)(vars);
  } catch {
    return template;
  }
}

/**
 * Render cho phần KHÔNG phải HTML (bản text, subject). Không escape: nếu escape
 * thì `?token=abc` thành `?token&#x3D;abc` — link trong bản text hỏng, subject
 * hiện "&amp;" nguyên văn. Biến chèn vào HTML vẫn đi qua renderField (có escape).
 * Subject bỏ xuống dòng để biến người dùng không chèn được header.
 */
export function renderPlain(template: string, vars: Record<string, string>): string {
  try {
    return compile(template, true)(vars);
  } catch {
    return template;
  }
}

function renderSubject(template: string, vars: Record<string, string>): string {
  return renderPlain(template, vars).replace(/[\r\n]+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// DB lookup with org override
// ---------------------------------------------------------------------------

type LoadedTemplate = {
  subject: string;
  bodyHtml: string;
  bodyText: string | null;
  source: "org" | "global";
};

async function loadTemplate(
  key: string,
  organizationId: string | null | undefined,
): Promise<LoadedTemplate | null> {
  if (organizationId) {
    const orgRow = await prisma.emailTemplate.findFirst({
      where: { organizationId, key, enabled: true },
      select: { subject: true, bodyHtml: true, bodyText: true },
    });
    if (orgRow) return { ...orgRow, source: "org" };
  }
  const globalRow = await prisma.emailTemplate.findFirst({
    where: { organizationId: null, key, enabled: true },
    select: { subject: true, bodyHtml: true, bodyText: true },
  });
  if (globalRow) return { ...globalRow, source: "global" };
  return null;
}

// ---------------------------------------------------------------------------
// Hard-coded fallbacks
// ---------------------------------------------------------------------------
// Last-resort defaults if DB is empty or every layer is disabled. Keeps
// auth/exam emails working even with a broken DB. Minimal — see seed file
// for full rich versions.

const FALLBACKS: Record<string, { subject: string; bodyHtml: string; bodyText: string }> = {
  "auth.verify_email": {
    subject: "Xác thực email cho Limio.vn",
    bodyHtml: `<p>Xin chào {{displayName}},</p><p>Xác thực email (TTL 24h): <a href="{{verificationUrl}}">{{verificationUrl}}</a></p>`,
    bodyText: `Xin chào {{displayName}},\n\nXác thực email (TTL 24h):\n{{verificationUrl}}`,
  },
  "auth.password_reset": {
    subject: "Yêu cầu đặt lại mật khẩu cho Limio.vn",
    bodyHtml: `<p>Xin chào {{displayName}},</p><p>Đặt lại mật khẩu (TTL 1h): <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào {{displayName}},\n\nĐặt lại mật khẩu (TTL 1h):\n{{resetUrl}}`,
  },
  "exam.access_code": {
    subject: "[{{examTitle}}] Mã dự thi của bạn",
    bodyHtml: `<p>Xin chào {{candidateName}},</p><p>Mã dự thi: <strong>{{accessCode}}</strong></p><p>Vào thi: <a href="{{claimUrl}}">{{claimUrl}}</a></p>`,
    bodyText: `Xin chào {{candidateName}},\n\nMã dự thi: {{accessCode}}\nVào thi: {{claimUrl}}`,
  },
  "exam.proctor_invite": {
    subject: "Bạn được mời làm giám thị trên Limio.vn",
    bodyHtml: `<p>Xin chào {{name}},</p><p>Đặt mật khẩu (TTL 1h): <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào {{name}},\n\nĐặt mật khẩu (TTL 1h):\n{{resetUrl}}`,
  },
  "exam.proctor_invite_bulk": {
    subject: "Bạn được mời làm giám thị trên Limio.vn",
    bodyHtml: `<p>Xin chào {{name}},</p><p>Đặt mật khẩu: <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào {{name}},\n\nĐặt mật khẩu: {{resetUrl}}`,
  },
  "exam.instructor_invite_bulk": {
    subject: "Bạn được mời làm GV phụ trách lớp trên Limio.vn",
    bodyHtml: `<p>Xin chào {{name}},</p><p>Đặt mật khẩu: <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào {{name}},\n\nĐặt mật khẩu: {{resetUrl}}`,
  },
  "cohort.instructor_invite": {
    subject: "Bạn được mời làm GV phụ trách lớp trên Limio.vn",
    bodyHtml: `<p>Xin chào {{name}},</p><p>Đặt mật khẩu (TTL 1h): <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào {{name}},\n\nĐặt mật khẩu (TTL 1h):\n{{resetUrl}}`,
  },
  "course.co_instructor_invite": {
    subject: "Bạn được thêm làm đồng giảng viên khóa \"{{courseTitle}}\" trên Limio.vn",
    bodyHtml: `<p>Xin chào,</p><p>Bạn vừa được thêm làm đồng giảng viên khóa <strong>{{courseTitle}}</strong>. Đặt mật khẩu để đăng nhập (TTL 1h): <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào,\n\nBạn vừa được thêm làm đồng giảng viên khóa {{courseTitle}}. Đặt mật khẩu để đăng nhập (TTL 1h):\n{{resetUrl}}`,
  },
  "org.member_invite": {
    subject: "Bạn được thêm vào {{orgName}} trên Limio.vn",
    bodyHtml: `<p>Xin chào {{name}},</p><p>Bạn vừa được thêm vào trường <strong>{{orgName}}</strong> trên Limio. Đặt mật khẩu để đăng nhập (TTL 1h): <a href="{{resetUrl}}">{{resetUrl}}</a></p>`,
    bodyText: `Xin chào {{name}},\n\nBạn vừa được thêm vào trường {{orgName}} trên Limio. Đặt mật khẩu để đăng nhập (TTL 1h):\n{{resetUrl}}`,
  },
  "course.access_expiring": {
    subject: "Khóa \"{{courseTitle}}\" của bạn sắp hết hạn truy cập",
    bodyHtml: `<p>Xin chào {{learnerName}},</p><p>Quyền truy cập khóa <strong>{{courseTitle}}</strong> của bạn sẽ hết hạn vào <strong>{{expiresAtDate}}</strong>. Gia hạn sớm để không bị gián đoạn việc học.</p>`,
    bodyText: `Xin chào {{learnerName}},\n\nQuyền truy cập khóa {{courseTitle}} của bạn sẽ hết hạn vào {{expiresAtDate}}. Gia hạn sớm để không bị gián đoạn việc học.`,
  },
  "flashcard.review_due": {
    subject: "{{dueCount}} thẻ đến hạn ôn trong khóa \"{{courseTitle}}\"",
    bodyHtml: `<p>Xin chào {{learnerName}},</p><p>Hôm nay bạn có <strong>{{dueCount}}</strong> thẻ đến hạn ôn trong khóa <strong>{{courseTitle}}</strong>. Vài phút ôn lúc này giúp bạn nhớ lâu hơn.</p>
<a class="button" href="{{reviewUrl}}">Ôn ngay</a>
<div class="linkbox">{{reviewUrl}}</div>
<p class="small">Bạn nhận thư này vì đã bật nhắc ôn qua email. <a href="{{unsubscribeUrl}}">Tắt nhắc ôn</a>: {{unsubscribeUrl}}</p>`,
    bodyText: `Xin chào {{learnerName}},\n\nHôm nay bạn có {{dueCount}} thẻ đến hạn ôn trong khóa {{courseTitle}}.\n\nÔn ngay: {{reviewUrl}}\n\nBạn nhận thư này vì đã bật nhắc ôn qua email. Tắt nhắc ôn: {{unsubscribeUrl}}`,
  },
  "flashcard.review_due_en": {
    subject: "{{dueCount}} cards are ready for review in {{courseTitle}}",
    bodyHtml: `<p>Hi {{learnerName}},</p><p>You have <strong>{{dueCount}}</strong> cards due for review today in <strong>{{courseTitle}}</strong>. A few minutes now helps you remember them for longer.</p>
<a class="button" href="{{reviewUrl}}">Review now</a>
<div class="linkbox">{{reviewUrl}}</div>
<p class="small">You get this email because you turned on review reminders. <a href="{{unsubscribeUrl}}">Turn reminders off</a>: {{unsubscribeUrl}}</p>`,
    bodyText: `Hi {{learnerName}},\n\nYou have {{dueCount}} cards due for review today in {{courseTitle}}.\n\nReview now: {{reviewUrl}}\n\nYou get this email because you turned on review reminders. Turn reminders off: {{unsubscribeUrl}}`,
  },
  "order.confirmation": {
    subject: "Limio xác nhận đơn hàng {{orderCode}}",
    bodyHtml: `<h1>Cảm ơn bạn đã mua khoá học!</h1>
<p>Xin chào <strong>{{learnerName}}</strong>,</p>
<p>Limio đã nhận được thanh toán của bạn và mở quyền học ngay. Cảm ơn bạn đã tin tưởng Limio.</p>
<table class="facts">
  <tr><td>Mã đơn hàng</td><td>{{orderCode}}</td></tr>
  <tr><td>Nội dung</td><td>{{itemTitle}}</td></tr>
  <tr><td>Số tiền</td><td>{{amountText}}</td></tr>
  <tr><td>Hình thức</td><td>{{methodLabel}}</td></tr>
  <tr><td>Thời điểm</td><td>{{paidAtText}}</td></tr>
  <tr><td>Hạn sử dụng</td><td>{{accessText}}</td></tr>
</table>
<a class="button" href="{{actionUrl}}">{{actionLabel}}</a>
<div class="linkbox">{{actionUrl}}</div>
<p class="small">Hãy giữ email này làm biên nhận. Cần hỗ trợ về đơn hàng, bạn chỉ cần trả lời thư này và nêu mã đơn hàng.</p>`,
    bodyText: `Xin chào {{learnerName}},\n\nLimio đã nhận được thanh toán của bạn và mở quyền học ngay. Cảm ơn bạn!\n\nMã đơn hàng: {{orderCode}}\nNội dung: {{itemTitle}}\nSố tiền: {{amountText}}\nHình thức: {{methodLabel}}\nThời điểm: {{paidAtText}}\nHạn sử dụng: {{accessText}}\n\n{{actionLabel}}: {{actionUrl}}\n\nHãy giữ email này làm biên nhận. Cần hỗ trợ, bạn chỉ cần trả lời thư này và nêu mã đơn hàng.`,
  },
  "plan.purchase_confirmation": {
    subject: "Limio đã nhận thanh toán gói {{planName}}",
    bodyHtml: `<h1>Cảm ơn thầy/cô đã nâng cấp gói!</h1>
<p>Limio đã nhận được thanh toán và mở gói <strong>{{planName}}</strong> cho tài khoản của thầy/cô.</p>
<table class="facts">
  <tr><td>Gói</td><td>{{planName}}</td></tr>
  <tr><td>Thời hạn</td><td>{{periodLabel}}</td></tr>
  <tr><td>Số tiền</td><td>{{amount}}</td></tr>
{{#if extendedUntil}}  <tr><td>Gia hạn đến</td><td>{{extendedUntil}}</td></tr>
{{else}}  <tr><td>Bắt đầu</td><td>{{startsAt}}</td></tr>
  <tr><td>Dùng đến</td><td>{{endsAt}}</td></tr>
{{/if}}</table>
<a class="button" href="{{actionUrl}}">Xem gói của tôi</a>
<div class="linkbox">{{actionUrl}}</div>
<p class="small">Hãy giữ email này làm biên nhận. Cần hỗ trợ, thầy/cô chỉ cần trả lời thư này.</p>`,
    bodyText: `Limio đã nhận được thanh toán và mở gói {{planName}} cho tài khoản của thầy/cô.\n\nGói: {{planName}}\nThời hạn: {{periodLabel}}\nSố tiền: {{amount}}\n{{#if extendedUntil}}Gia hạn đến: {{extendedUntil}}{{else}}Bắt đầu: {{startsAt}}\nDùng đến: {{endsAt}}{{/if}}\n\nXem gói của tôi: {{actionUrl}}\n\nHãy giữ email này làm biên nhận. Cần hỗ trợ, thầy/cô chỉ cần trả lời thư này.`,
  },
  "plan.expiring": {
    subject: "{{#if headline}}{{headline}}{{else}}Gói tài khoản Limio sắp hết hạn{{/if}}",
    bodyHtml: `<h1>{{#if headline}}{{headline}}{{else}}Gói tài khoản Limio sắp hết hạn{{/if}}</h1>
<p>Gói <strong>{{planName}}</strong>{{#if orgName}} của tổ chức <strong>{{orgName}}</strong>{{/if}} trên Limio còn <strong>{{daysLeft}} ngày</strong>, dùng được đến hết ngày {{endsAt}}.</p>
<p>{{renewText}}</p>
{{#if actionUrl}}<a class="button" href="{{actionUrl}}">Mở trang Gói tài khoản</a>
<div class="linkbox">{{actionUrl}}</div>{{/if}}
<p class="small">Hết hạn, tài khoản trở về gói Miễn phí; nội dung đã tạo vẫn được giữ nguyên.</p>`,
    bodyText: `Gói {{planName}}{{#if orgName}} của tổ chức {{orgName}}{{/if}} trên Limio còn {{daysLeft}} ngày, dùng được đến hết ngày {{endsAt}}.\n\n{{renewText}}\n{{#if actionUrl}}\nMở trang Gói tài khoản: {{actionUrl}}\n{{/if}}\nHết hạn, tài khoản trở về gói Miễn phí; nội dung đã tạo vẫn được giữ nguyên.`,
  },
  "course.activated": {
    subject: "Đã kích hoạt: {{itemTitle}}",
    bodyHtml: `<h1>Kích hoạt thành công!</h1>
<p>Xin chào <strong>{{learnerName}}</strong>,</p>
<p>Mã kích hoạt của bạn đã được áp dụng. Quyền học đã sẵn sàng.</p>
<table class="facts">
  <tr><td>Nội dung</td><td>{{itemTitle}}</td></tr>
  <tr><td>Hạn sử dụng</td><td>{{accessText}}</td></tr>
</table>
<a class="button" href="{{actionUrl}}">{{actionLabel}}</a>
<div class="linkbox">{{actionUrl}}</div>
<p class="small">Vì lý do an toàn, email này không in lại mã kích hoạt.</p>`,
    bodyText: `Xin chào {{learnerName}},\n\nMã kích hoạt của bạn đã được áp dụng. Quyền học đã sẵn sàng.\n\nNội dung: {{itemTitle}}\nHạn sử dụng: {{accessText}}\n\n{{actionLabel}}: {{actionUrl}}\n\nVì lý do an toàn, email này không in lại mã kích hoạt.`,
  },
  "course.welcome": {
    subject: "Chào mừng bạn đến với {{courseTitle}}!",
    bodyHtml: `<p>Xin chào {{learnerName}},</p><p>Chào mừng bạn đến với khoá học <strong>{{courseTitle}}</strong> trên Limio.vn!</p><p>Bắt đầu học: <a href="{{courseUrl}}">{{courseUrl}}</a></p>`,
    bodyText: `Xin chào {{learnerName}},\n\nChào mừng bạn đến với khoá học {{courseTitle}}.\nBắt đầu học tại: {{courseUrl}}`,
  },
  "instructor.application_approved": {
    subject: "Chúc mừng! Tài khoản giáo viên của bạn trên Limio đã được duyệt",
    bodyHtml: `<p>Xin chào {{displayName}},</p><p>Chúc mừng bạn! Đơn đăng ký giáo viên của bạn đã được duyệt. Bạn có thể bắt đầu tạo khoá học đầu tiên ngay bây giờ.</p><p><a href="{{dashboardUrl}}">{{dashboardUrl}}</a></p>`,
    bodyText: `Xin chào {{displayName}},\n\nChúc mừng bạn! Đơn đăng ký giáo viên của bạn đã được duyệt. Bắt đầu tại: {{dashboardUrl}}`,
  },
  "instructor.application_rejected": {
    subject: "Về đơn đăng ký giáo viên của bạn trên Limio",
    bodyHtml: `<p>Xin chào {{displayName}},</p><p>Cảm ơn bạn đã quan tâm đến việc dạy trên Limio. Rất tiếc, lần này chúng tôi chưa thể duyệt đơn của bạn.</p><p>Lý do: {{reason}}</p><p>Bạn vẫn dùng tài khoản học viên bình thường và có thể nộp lại đơn khi bổ sung thêm thông tin.</p>`,
    bodyText: `Xin chào {{displayName}},\n\nRất tiếc, lần này chúng tôi chưa thể duyệt đơn giáo viên của bạn.\nLý do: {{reason}}\n\nBạn vẫn dùng tài khoản học viên bình thường và có thể nộp lại đơn khi bổ sung thêm thông tin.`,
  },
  "exam.grade_published": {
    subject: "[{{examTitle}}] Kết quả thi của bạn đã có",
    bodyHtml: `<p>Xin chào {{candidateName}},</p><p>Kết quả kỳ thi <strong>{{examTitle}}</strong> đã được công bố.</p><p><strong>Điểm: {{score}} / {{maxScore}}</strong></p><p>Xem chi tiết: <a href="{{resultUrl}}">{{resultUrl}}</a></p>`,
    bodyText: `Xin chào {{candidateName}},\n\nKết quả kỳ thi {{examTitle}}: {{score}} / {{maxScore}}\nXem chi tiết: {{resultUrl}}`,
  },
  "exam.deadline_reminder": {
    subject: "Nhắc lịch: {{examTitle}} mở thi sau {{hoursUntilOpen}} giờ",
    bodyHtml: `<p>Xin chào {{candidateName}},</p><p>Kỳ thi <strong>{{examTitle}}</strong> sẽ mở vào <strong>{{examOpensAt}}</strong> (còn {{hoursUntilOpen}} giờ nữa).</p><p>Mã dự thi: <strong>{{accessCode}}</strong></p><p>Vào thi: <a href="{{claimUrl}}">{{claimUrl}}</a></p>`,
    bodyText: `Xin chào {{candidateName}},\n\nKỳ thi {{examTitle}} sẽ mở vào {{examOpensAt}} (còn {{hoursUntilOpen}} giờ).\nMã dự thi: {{accessCode}}\nLink: {{claimUrl}}`,
  },
  "gamification.level_up": {
    subject: "🎉 Chúc mừng! Bạn vừa đạt cấp {{newLevel}}",
    bodyHtml: `<p>Xin chào {{learnerName}},</p><p>Chúc mừng bạn vừa đạt <strong>Cấp {{newLevel}}</strong> — {{levelTitle}}!</p><p>Tổng XP: <strong>{{totalXp}}</strong></p><p>Xem hồ sơ: <a href="{{profileUrl}}">{{profileUrl}}</a></p>`,
    bodyText: `Chúc mừng {{learnerName}}!\n\nBạn vừa đạt Cấp {{newLevel}} - {{levelTitle}}.\nTổng XP: {{totalXp}}\nHồ sơ: {{profileUrl}}`,
  },
  "gamification.badge_earned": {
    subject: "🏆 Bạn vừa nhận huy hiệu: {{badgeName}}",
    bodyHtml: `<p>Xin chào {{learnerName}},</p><p>Bạn vừa nhận được huy hiệu <strong>{{badgeName}}</strong>!</p><p>{{badgeDescription}}</p><p>Xem huy hiệu: <a href="{{badgesUrl}}">{{badgesUrl}}</a></p>`,
    bodyText: `Xin chào {{learnerName}},\n\nBạn vừa nhận huy hiệu: {{badgeName}}\n{{badgeDescription}}\n\nXem tại: {{badgesUrl}}`,
  },
  "class.meeting_summary": {
    subject: "Tổng kết buổi học: {{meetingLabel}} — {{courseTitle}}",
    bodyHtml: `<p>Chào {{learnerName}},</p><p>Tổng kết buổi <strong>{{meetingLabel}}</strong> ({{meetingDate}}), lớp {{sectionName}}.</p>{{{makeupHtml}}}{{#if learnedHtml}}<p><strong>Hôm nay học</strong></p>{{{learnedHtml}}}{{/if}}{{#if vocabHtml}}<p><strong>Từ vựng cần ôn</strong></p>{{{vocabHtml}}}{{/if}}{{#if homeworkHtml}}<p><strong>Bài tập về nhà</strong></p>{{{homeworkHtml}}}{{/if}}<p>{{nextText}}</p><p><a href="{{appUrl}}">Xem lại trong Limio</a></p><p><small><a href="{{unsubscribeUrl}}">Không nhận email này nữa</a> (vẫn xem được trong ứng dụng)</small></p>`,
    bodyText: `Chào {{learnerName}},\n\nTổng kết buổi {{meetingLabel}} ({{meetingDate}}), lớp {{sectionName}}.\n{{makeupText}}\n{{#if learnedText}}\nHôm nay học:\n{{learnedText}}\n{{/if}}{{#if vocabText}}\nTừ vựng cần ôn:\n{{vocabText}}\n{{/if}}{{#if homeworkText}}\nBài tập về nhà:\n{{homeworkText}}\n{{/if}}\n{{nextText}}\n\nXem lại: {{appUrl}}\nKhông nhận email này nữa: {{unsubscribeUrl}}`,
  },
  "class.student_note": {
    subject: "{{correctionLabel}}Nhận xét buổi học: {{meetingLabel}} — {{courseTitle}}",
    bodyHtml: `<p>Chào {{learnerName}},</p><p>Nhận xét của thầy/cô sau buổi <strong>{{meetingLabel}}</strong> ({{meetingDate}}), lớp {{sectionName}}:</p>{{{noteHtml}}}<p><a href="{{appUrl}}">Xem lại trong Limio</a></p><p><small><a href="{{unsubscribeUrl}}">Không nhận email này nữa</a> (vẫn xem được trong ứng dụng)</small></p>`,
    bodyText: `Chào {{learnerName}},\n\nNhận xét của thầy/cô sau buổi {{meetingLabel}} ({{meetingDate}}), lớp {{sectionName}}:\n\n{{noteText}}\n\nXem lại: {{appUrl}}\nKhông nhận email này nữa: {{unsubscribeUrl}}`,
  },
  "notification.weekly_digest": {
    subject: "Tóm tắt tuần qua trên Limio.vn",
    bodyHtml: `<p>Xin chào {{learnerName}},</p><p>Tuần này bạn đã hoàn thành <strong>{{lessonsCompleted}}</strong> bài học, làm <strong>{{quizzesTaken}}</strong> quiz, kiếm <strong>{{xpEarned}} XP</strong> và duy trì streak <strong>{{streakDays}} ngày</strong>.</p><p><a href="{{dashboardUrl}}">Vào học ngay</a></p>`,
    bodyText: `Xin chào {{learnerName}},\n\nTuần này: {{lessonsCompleted}} bài học, {{quizzesTaken}} quiz, {{xpEarned}} XP, streak {{streakDays}} ngày.\nVào học: {{dashboardUrl}}`,
  },
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function renderTemplate(input: {
  key: TemplateKey;
  variables: Record<string, string | number | null | undefined>;
  organizationId?: string | null;
}): Promise<RenderedTemplate> {
  const vars = normalizeVars(input.variables);
  const loaded = await loadTemplate(input.key, input.organizationId);

  if (loaded) {
    const inner = renderField(loaded.bodyHtml, vars);
    const text = loaded.bodyText ? renderPlain(loaded.bodyText, vars) : stripHtml(inner);
    const subject = renderSubject(loaded.subject, vars);
    return { subject, html: frame(inner, subject, text), text, source: loaded.source };
  }

  const fb = FALLBACKS[input.key];
  if (!fb) {
    throw new Error(
      `No template found for key=${input.key} (no DB row + no hard-coded fallback)`,
    );
  }
  const subject = renderSubject(fb.subject, vars);
  const text = renderPlain(fb.bodyText, vars);
  return {
    subject,
    html: frame(renderField(fb.bodyHtml, vars), subject, text),
    text,
    source: "fallback",
  };
}

export async function sendTemplatedEmail(
  input: SendTemplatedEmailInput,
): Promise<SendResult & { source: RenderedTemplate["source"] }> {
  const rendered = await renderTemplate({
    key: input.key,
    variables: input.variables,
    organizationId: input.organizationId ?? null,
  });
  const result = await sendEmail({
    to: input.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    templateKey: input.key,
  });
  // sendEmail không bao giờ throw — lỗi provider (rate limit, domain chưa verify,
  // mất mạng) chỉ nằm trong SendResult. Nhiều caller không đọc nó, nên ghi log tập
  // trung ở đây để thất bại không còn im lặng.
  if (!result.delivered && !result.loggedOnly) {
    console.error(
      `[email:send_failed] key=${input.key} to=${maskEmail(input.to)} source=${rendered.source} error=${JSON.stringify(result.error ?? "unknown")}`,
    );
  }
  return { ...result, source: rendered.source };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Bọc nội dung vào khung thương hiệu; bỏ qua nếu đã là tài liệu HTML hoàn chỉnh. */
function frame(inner: string, subject: string, text: string): string {
  return composeEmailHtml(inner, subject, text);
}

/**
 * Nội dung gọn (đã render Handlebars) → HTML email hoàn chỉnh: thêm style inline cho
 * các thẻ/khối của template rồi bọc khung thương hiệu. Dùng chung cho gửi thật,
 * gửi test và xem trước trong admin để cả ba luôn cho ra cùng một kết quả.
 */
export function composeEmailHtml(inner: string, subject: string, text = ""): string {
  if (/<html[\s>]/i.test(inner)) return inner;
  const preheader = text.replace(/\s+/g, " ").trim().slice(0, 110);
  return wrapEmail({ bodyHtml: emailize(inner), subject, preheader });
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, 2)}***@${domain}`;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n\s*\n\s*\n/g, "\n\n")
    .trim();
}
