/**
 * Seed email templates as GLOBAL defaults (organizationId = NULL).
 * Idempotent — chạy an toàn mỗi lần deploy (xem CMD của image migrator).
 *
 * Per-organization overrides are created lazily through the admin UI
 * (one row per (org, key) when an org admin first saves a change).
 * sendTemplatedEmail() prefers org-specific row, then falls back to
 * this global row, then to hard-coded defaults (core-lms/email/templates.ts).
 *
 * Body là HTML GỌN (không có style) để admin dễ đọc/sửa. Lúc gửi, core-lms
 * `emailize()` thêm style inline cho các thẻ và các khối đặc biệt, `wrapEmail` bọc
 * khung thương hiệu (logo, thẻ, chân thư) — nên đổi thiết kế một chỗ là đổi mọi email.
 * Xem danh sách thẻ/khối hỗ trợ ở packages/core-lms/src/email/emailize.ts.
 * Cú pháp biến: Handlebars {{variableName}}.
 *
 * Chạy lại KHÔNG ghi đè template mà admin đã sửa (updatedByUserId khác null).
 */
import { PrismaClient, type Prisma } from "./generated/client";

const prisma = new PrismaClient();

type VariableSpec = {
  name: string;
  label: string;
  example: string;
  required?: boolean;
};

type TemplateSeed = {
  key: string;
  name: string;
  description: string;
  category: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  variables: VariableSpec[];
};

const V = {
  displayName: { name: "displayName", label: "Tên người dùng", example: "Nguyễn Văn A", required: true },
  name: { name: "name", label: "Tên người được mời", example: "Trần Thị B", required: true },
  resetUrl: { name: "resetUrl", label: "Link đặt mật khẩu", example: "https://limio.vn/reset?token=abc", required: true },
  learnerName: { name: "learnerName", label: "Tên học viên", example: "Nguyễn Văn A", required: true },
  candidateName: { name: "candidateName", label: "Tên thí sinh", example: "Nguyễn Văn A", required: true },
  courseTitle: { name: "courseTitle", label: "Tên khoá học", example: "Lập trình Python cơ bản", required: true },
  examTitle: { name: "examTitle", label: "Tên kỳ thi", example: "Kỳ thi cuối kỳ", required: true },
} as const;

// Trình dựng HTML gọn: chỉ sinh thẻ đơn giản + class, KHÔNG có style (style thêm lúc gửi).
const h = {
  title: (t: string) => `<h1>${t}</h1>`,
  p: (t: string) => `<p>${t}</p>`,
  button: (urlVar: string, label: string) => `<a class="button" href="{{${urlVar}}}">${label}</a>`,
  linkFallback: (urlVar: string) => `<div class="linkbox">{{${urlVar}}}</div>`,
  codeCard: (label: string, valueVar: string) => `<div class="code" data-label="${label}">{{${valueVar}}}</div>`,
  note: (t: string, tone: "info" | "warn" = "info") => `<div class="note${tone === "warn" ? " warn" : ""}">${t}</div>`,
  small: (t: string) => `<p class="small">${t}</p>`,
  facts: (rows: Array<[string, string]>) =>
    `<table class="facts">\n${rows.map(([k, v]) => `  <tr><td>${k}</td><td>${v}</td></tr>`).join("\n")}\n</table>`,
};

const hello = (v: string) => h.p(`Xin chào <strong>{{${v}}}</strong>,`);
const resetNote = h.note("⏱ Liên kết đặt mật khẩu có hiệu lực trong <strong>1 giờ</strong> và chỉ dùng được một lần.");
const ignoreSmall = h.small("Nếu bạn không biết lý do mình nhận được thư này, hãy bỏ qua nó một cách an toàn.");

const TEMPLATES: TemplateSeed[] = [
  // ============ AUTH ============
  {
    key: "auth.verify_email",
    name: "Xác thực email đăng ký",
    description: "Gửi khi học viên đăng ký tài khoản mới. Link có hiệu lực 24h.",
    category: "auth",
    subject: "Xác thực email để bắt đầu học trên Limio",
    bodyHtml: [
      h.title("Xác thực email của bạn"),
      hello("displayName"),
      h.p("Cảm ơn bạn đã đăng ký Limio. Chỉ còn một bước nữa: hãy xác thực địa chỉ email để kích hoạt tài khoản và bắt đầu học."),
      h.button("verificationUrl", "Xác thực email"),
      h.note("⏱ Liên kết có hiệu lực trong <strong>24 giờ</strong>."),
      h.linkFallback("verificationUrl"),
      h.small("Nếu bạn không tạo tài khoản này, hãy bỏ qua email — sẽ không có gì thay đổi."),
    ].join("\n"),
    bodyText: `Xin chào {{displayName}},

Cảm ơn bạn đã đăng ký Limio. Hãy xác thực email để kích hoạt tài khoản (liên kết có hiệu lực 24 giờ):
{{verificationUrl}}

Nếu bạn không tạo tài khoản này, hãy bỏ qua email.`,
    variables: [
      V.displayName,
      { name: "verificationUrl", label: "Link xác thực", example: "https://limio.vn/verify?token=abc123", required: true },
    ],
  },
  {
    key: "auth.password_reset",
    name: "Quên mật khẩu",
    description: "Gửi khi user yêu cầu đặt lại mật khẩu. Link có hiệu lực 1h.",
    category: "auth",
    subject: "Đặt lại mật khẩu Limio của bạn",
    bodyHtml: [
      h.title("Đặt lại mật khẩu"),
      hello("displayName"),
      h.p("Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Limio của bạn. Nhấn nút bên dưới để tạo mật khẩu mới."),
      h.button("resetUrl", "Đặt lại mật khẩu"),
      resetNote,
      h.linkFallback("resetUrl"),
      h.small("Bạn không yêu cầu đặt lại? Hãy bỏ qua email này — mật khẩu hiện tại của bạn vẫn an toàn."),
    ].join("\n"),
    bodyText: `Xin chào {{displayName}},

Nhấn liên kết sau để đặt lại mật khẩu (có hiệu lực 1 giờ):
{{resetUrl}}

Nếu bạn không yêu cầu, hãy bỏ qua email này — mật khẩu hiện tại vẫn an toàn.`,
    variables: [V.displayName, V.resetUrl],
  },

  // ============ EXAM ============
  {
    key: "exam.access_code",
    name: "Mã dự thi cho thí sinh",
    description: "Gửi mã dự thi sau khi GV bấm 'Gửi mã' ở trang quản lý thí sinh. Có giờ mở/đóng kỳ thi.",
    category: "exam",
    subject: "[{{examTitle}}] Mã dự thi của bạn",
    bodyHtml: [
      h.title("Mã dự thi của bạn"),
      hello("candidateName"),
      h.p("Bạn được mời tham gia kỳ thi <strong>{{examTitle}}</strong>. Đây là mã dự thi cá nhân của bạn:"),
      h.codeCard("Mã dự thi", "accessCode"),
      h.facts([
        ["Mở thi", "{{examOpensAt}}"],
        ["Đóng thi", "{{examClosesAt}}"],
        ["Thời lượng", "{{examDurationMin}} phút"],
      ]),
      h.button("claimUrl", "Vào thi"),
      h.note("🔒 Mã dự thi là của riêng bạn — vui lòng <strong>không chia sẻ</strong> cho người khác.", "warn"),
      h.linkFallback("claimUrl"),
    ].join("\n"),
    bodyText: `Mã dự thi cho {{examTitle}}

Xin chào {{candidateName}},

Mã dự thi của bạn: {{accessCode}}

Mở thi:      {{examOpensAt}}
Đóng thi:    {{examClosesAt}}
Thời lượng:  {{examDurationMin}} phút

Vào thi tại: {{claimUrl}}

Lưu ý: mã dự thi là cá nhân — không chia sẻ cho người khác.`,
    variables: [
      V.candidateName,
      V.examTitle,
      { name: "accessCode", label: "Mã dự thi", example: "X65DMJZD", required: true },
      { name: "examOpensAt", label: "Giờ mở thi", example: "08:00, 20/05/2026", required: true },
      { name: "examClosesAt", label: "Giờ đóng thi", example: "10:00, 20/05/2026", required: true },
      { name: "examDurationMin", label: "Thời lượng (phút)", example: "90", required: true },
      { name: "claimUrl", label: "Link vào thi", example: "https://limio.vn/exam/X65DMJZD", required: true },
    ],
  },
  {
    key: "exam.proctor_invite",
    name: "Mời giám thị coi thi",
    description: "Gửi khi GV thêm email giám thị mới vào một phòng thi.",
    category: "exam",
    subject: "Bạn được mời làm giám thị trên Limio",
    bodyHtml: [
      h.title("Bạn được mời làm giám thị"),
      hello("name"),
      h.p("Bạn vừa được phân công làm <strong>giám thị phòng thi</strong> trên Limio. Hãy đặt mật khẩu để đăng nhập và xem phòng thi của mình."),
      h.button("resetUrl", "Đặt mật khẩu"),
      resetNote,
      h.p("Sau khi đăng nhập, chọn <strong>“Giám sát phòng thi”</strong> ở menu bên trái để xem các phòng bạn phụ trách."),
      h.linkFallback("resetUrl"),
      ignoreSmall,
    ].join("\n"),
    bodyText: `Xin chào {{name}},

Bạn được mời làm giám thị phòng thi trên Limio.

Đặt mật khẩu (có hiệu lực 1 giờ):
{{resetUrl}}

Sau khi đăng nhập, chọn "Giám sát phòng thi" ở menu bên trái để xem các phòng bạn phụ trách.`,
    variables: [V.name, V.resetUrl],
  },
  {
    key: "exam.proctor_invite_bulk",
    name: "Mời giám thị (bulk import)",
    description: "Gửi khi GV upload file kỳ thi có cột email giám thị.",
    category: "exam",
    subject: "Bạn được mời làm giám thị trên Limio",
    bodyHtml: [
      h.title("Bạn được mời làm giám thị"),
      hello("name"),
      h.p("Bạn vừa được thêm làm <strong>giám thị phòng thi</strong> trên Limio. Hãy đặt mật khẩu để đăng nhập."),
      h.button("resetUrl", "Đặt mật khẩu"),
      resetNote,
      h.linkFallback("resetUrl"),
      ignoreSmall,
    ].join("\n"),
    bodyText: `Xin chào {{name}},

Bạn được mời làm giám thị phòng thi trên Limio.
Đặt mật khẩu: {{resetUrl}}`,
    variables: [V.name, V.resetUrl],
  },
  {
    key: "exam.instructor_invite_bulk",
    name: "Mời GV phụ trách lớp (bulk exam upload)",
    description: "Gửi khi GV upload file kỳ thi có cột email GV phụ trách lớp.",
    category: "exam",
    subject: "Bạn được mời làm giảng viên phụ trách lớp trên Limio",
    bodyHtml: [
      h.title("Bạn được mời phụ trách lớp học"),
      hello("name"),
      h.p("Bạn vừa được thêm làm <strong>giảng viên phụ trách lớp học</strong> trên Limio. Hãy đặt mật khẩu để bắt đầu."),
      h.button("resetUrl", "Đặt mật khẩu"),
      resetNote,
      h.linkFallback("resetUrl"),
      ignoreSmall,
    ].join("\n"),
    bodyText: `Xin chào {{name}},

Bạn được mời làm giảng viên phụ trách lớp học trên Limio.
Đặt mật khẩu: {{resetUrl}}`,
    variables: [V.name, V.resetUrl],
  },
  {
    key: "exam.grade_published",
    name: "Thông báo điểm thi đã chấm",
    description: "[Chưa active] Gửi cho thí sinh sau khi điểm thi được chấm + publish.",
    category: "exam",
    subject: "[{{examTitle}}] Kết quả thi của bạn đã có",
    bodyHtml: [
      h.title("Kết quả thi của bạn đã có"),
      hello("candidateName"),
      h.p("Kết quả kỳ thi <strong>{{examTitle}}</strong> đã được công bố."),
      h.codeCard("Điểm số", "score"),
      h.facts([
        ["Kỳ thi", "{{examTitle}}"],
        ["Thang điểm", "{{maxScore}}"],
      ]),
      h.button("resultUrl", "Xem chi tiết kết quả"),
      h.linkFallback("resultUrl"),
    ].join("\n"),
    bodyText: `Xin chào {{candidateName}},

Kết quả kỳ thi {{examTitle}}: {{score}} / {{maxScore}}
Xem chi tiết: {{resultUrl}}`,
    variables: [
      V.candidateName,
      V.examTitle,
      { name: "score", label: "Điểm đạt được", example: "8.5", required: true },
      { name: "maxScore", label: "Điểm tối đa", example: "10", required: true },
      { name: "resultUrl", label: "Link xem chi tiết", example: "https://limio.vn/exam/result/xyz", required: true },
    ],
  },
  {
    key: "exam.deadline_reminder",
    name: "Nhắc lịch thi sắp tới",
    description: "[Chưa active] Gửi 24h trước giờ mở thi để nhắc thí sinh.",
    category: "exam",
    subject: "Nhắc lịch: {{examTitle}} mở thi sau {{hoursUntilOpen}} giờ",
    bodyHtml: [
      h.title("Sắp đến giờ thi"),
      hello("candidateName"),
      h.p("Kỳ thi <strong>{{examTitle}}</strong> sắp bắt đầu. Hãy chuẩn bị sẵn mã dự thi của bạn:"),
      h.codeCard("Mã dự thi", "accessCode"),
      h.facts([
        ["Mở thi lúc", "{{examOpensAt}}"],
        ["Còn lại", "{{hoursUntilOpen}} giờ"],
      ]),
      h.button("claimUrl", "Vào thi"),
      h.linkFallback("claimUrl"),
    ].join("\n"),
    bodyText: `Xin chào {{candidateName}},

Kỳ thi {{examTitle}} sẽ mở vào {{examOpensAt}} (còn {{hoursUntilOpen}} giờ).
Mã dự thi: {{accessCode}}
Vào thi: {{claimUrl}}`,
    variables: [
      V.candidateName,
      V.examTitle,
      { name: "examOpensAt", label: "Giờ mở thi", example: "08:00, 20/05/2026", required: true },
      { name: "hoursUntilOpen", label: "Số giờ còn lại", example: "24", required: true },
      { name: "accessCode", label: "Mã dự thi", example: "X65DMJZD", required: true },
      { name: "claimUrl", label: "Link vào thi", example: "https://limio.vn/exam/X65DMJZD", required: true },
    ],
  },

  // ============ COHORT ============
  {
    key: "cohort.instructor_invite",
    name: "Mời GV phụ trách lớp (cohort)",
    description: "Gửi khi admin gán email GV cho 1 cohort (đơn lẻ hoặc bulk upload cohort).",
    category: "cohort",
    subject: "Bạn được mời làm giảng viên phụ trách lớp trên Limio",
    bodyHtml: [
      h.title("Bạn được mời phụ trách lớp học"),
      hello("name"),
      h.p("Bạn vừa được phân công làm <strong>giảng viên phụ trách một lớp học</strong> trên Limio. Hãy đặt mật khẩu để đăng nhập và xem các lớp của mình."),
      h.button("resetUrl", "Đặt mật khẩu"),
      resetNote,
      h.linkFallback("resetUrl"),
      ignoreSmall,
    ].join("\n"),
    bodyText: `Xin chào {{name}},

Bạn được mời làm giảng viên phụ trách một lớp học trên Limio.

Đặt mật khẩu (có hiệu lực 1 giờ):
{{resetUrl}}

Sau khi đăng nhập, bạn sẽ thấy các lớp được phân công.`,
    variables: [V.name, V.resetUrl],
  },

  // ============ COURSE ============
  {
    key: "course.co_instructor_invite",
    name: "Mời đồng giảng viên khoá học",
    description: "Gửi khi GV thêm email một người chưa có tài khoản làm đồng giảng viên khoá học.",
    category: "course",
    subject: "Bạn được thêm làm đồng giảng viên khoá “{{courseTitle}}”",
    bodyHtml: [
      h.title("Bạn là đồng giảng viên"),
      h.p("Xin chào,"),
      h.p("Bạn vừa được thêm làm <strong>đồng giảng viên</strong> của khoá học <strong>{{courseTitle}}</strong> trên Limio. Hãy đặt mật khẩu để đăng nhập và cùng quản lý khoá học."),
      h.button("resetUrl", "Đặt mật khẩu"),
      resetNote,
      h.linkFallback("resetUrl"),
      ignoreSmall,
    ].join("\n"),
    bodyText: `Xin chào,

Bạn vừa được thêm làm đồng giảng viên khoá {{courseTitle}} trên Limio.

Đặt mật khẩu (có hiệu lực 1 giờ):
{{resetUrl}}`,
    variables: [V.courseTitle, V.resetUrl],
  },
  {
    key: "instructor.application_approved",
    name: "Đơn giáo viên được duyệt",
    description: "Gửi khi admin duyệt đơn xin làm giáo viên: chúc mừng và mời vào tạo khoá học đầu tiên.",
    category: "auth",
    subject: "Chúc mừng! Tài khoản giáo viên của bạn trên Limio đã được duyệt",
    bodyHtml: [
      h.title("Chúc mừng bạn! 🎉"),
      hello("displayName"),
      h.p("Đơn đăng ký giáo viên của bạn trên Limio đã được <strong>duyệt</strong>. Từ giờ bạn có thể soạn khoá học, giao bài tập, tổ chức đợt thi và giảng trực tiếp."),
      h.button("dashboardUrl", "Bắt đầu dạy"),
      h.linkFallback("dashboardUrl"),
      h.small("Chào mừng bạn đến với cộng đồng giáo viên của Limio. Dạy thật phiêu, học thật yêu."),
    ].join("\n"),
    bodyText: `Xin chào {{displayName}},

Chúc mừng bạn! Đơn đăng ký giáo viên của bạn trên Limio đã được duyệt.
Bắt đầu dạy tại: {{dashboardUrl}}`,
    variables: [
      V.displayName,
      { name: "dashboardUrl", label: "Link vào khu giáo viên", example: "https://limio.vn/instructor/dashboard", required: true },
    ],
  },
  {
    key: "instructor.application_rejected",
    name: "Đơn giáo viên bị từ chối",
    description: "Gửi khi admin từ chối đơn xin làm giáo viên, kèm lý do. Người nộp vẫn dùng tài khoản học viên và có thể nộp lại.",
    category: "auth",
    subject: "Về đơn đăng ký giáo viên của bạn trên Limio",
    bodyHtml: [
      h.title("Về đơn đăng ký giáo viên"),
      hello("displayName"),
      h.p("Cảm ơn bạn đã quan tâm đến việc dạy trên Limio. Rất tiếc, lần này chúng tôi chưa thể duyệt đơn của bạn."),
      h.note("<strong>Lý do:</strong> {{reason}}"),
      h.p("Bạn vẫn dùng tài khoản học viên bình thường, và có thể nộp lại đơn khi bổ sung thêm thông tin."),
    ].join("\n"),
    bodyText: `Xin chào {{displayName}},

Rất tiếc, lần này chúng tôi chưa thể duyệt đơn giáo viên của bạn.
Lý do: {{reason}}

Bạn vẫn dùng tài khoản học viên bình thường và có thể nộp lại đơn khi bổ sung thêm thông tin.`,
    variables: [
      V.displayName,
      { name: "reason", label: "Lý do từ chối", example: "Chưa xác minh được đơn vị công tác.", required: true },
    ],
  },
  {
    key: "course.welcome",
    name: "Welcome khi enroll khoá học",
    description: "Gửi sau khi học viên enroll thành công vào 1 khoá.",
    category: "course",
    subject: "Chào mừng bạn đến với {{courseTitle}}!",
    bodyHtml: [
      h.title("Chào mừng bạn đến với khoá học"),
      hello("learnerName"),
      h.p("Bạn đã ghi danh thành công vào khoá học <strong>{{courseTitle}}</strong>. Mọi bài học đã sẵn sàng — hãy bắt đầu ngay khi bạn muốn."),
      h.button("courseUrl", "Bắt đầu học"),
      h.linkFallback("courseUrl"),
      h.small("Chúc bạn có một hành trình học tập thật hiệu quả."),
    ].join("\n"),
    bodyText: `Xin chào {{learnerName}},

Bạn đã ghi danh thành công vào khoá {{courseTitle}}.
Bắt đầu học tại: {{courseUrl}}`,
    variables: [
      V.learnerName,
      V.courseTitle,
      { name: "courseUrl", label: "Link khoá học", example: "https://limio.vn/learn/python", required: true },
    ],
  },
  {
    key: "course.access_expiring",
    name: "Nhắc sắp hết hạn truy cập khoá học",
    description: "Gửi tự động (cron hằng ngày) trước khi quyền truy cập khoá học của học viên hết hạn.",
    category: "course",
    subject: "Khoá “{{courseTitle}}” của bạn sắp hết hạn truy cập",
    bodyHtml: [
      h.title("Khoá học sắp hết hạn"),
      hello("learnerName"),
      h.p("Quyền truy cập khoá học của bạn sắp kết thúc. Hãy hoàn thành phần còn lại hoặc gia hạn sớm để việc học không bị gián đoạn."),
      h.facts([
        ["Khoá học", "{{courseTitle}}"],
        ["Hết hạn vào", "{{expiresAtDate}}"],
      ]),
      h.note("Sau ngày này bạn sẽ không thể xem nội dung khoá học nữa.", "warn"),
    ].join("\n"),
    bodyText: `Xin chào {{learnerName}},

Quyền truy cập khoá {{courseTitle}} của bạn sẽ hết hạn vào {{expiresAtDate}}. Hãy gia hạn sớm để không bị gián đoạn việc học.`,
    variables: [
      V.learnerName,
      V.courseTitle,
      { name: "expiresAtDate", label: "Ngày hết hạn", example: "30/10/2026", required: true },
    ],
  },

  {
    key: "order.confirmation",
    name: "Xác nhận đơn hàng (đã thanh toán)",
    description: "Gửi một lần ngay khi thanh toán thành công (VNPay, SePay…) và quyền học đã mở: cảm ơn + biên nhận.",
    category: "course",
    subject: "Limio xác nhận đơn hàng {{orderCode}}",
    bodyHtml: [
      h.title("Cảm ơn bạn đã mua khoá học!"),
      hello("learnerName"),
      h.p("Limio đã nhận được thanh toán của bạn và mở quyền học ngay. Cảm ơn bạn đã tin tưởng Limio."),
      h.facts([
        ["Mã đơn hàng", "{{orderCode}}"],
        ["Nội dung", "{{itemTitle}}"],
        ["Số tiền", "{{amountText}}"],
        ["Hình thức", "{{methodLabel}}"],
        ["Thời điểm", "{{paidAtText}}"],
        ["Hạn sử dụng", "{{accessText}}"],
      ]),
      h.button("actionUrl", "{{actionLabel}}"),
      h.linkFallback("actionUrl"),
      h.small("Hãy giữ email này làm biên nhận. Cần hỗ trợ về đơn hàng, bạn chỉ cần trả lời thư này và nêu mã đơn hàng."),
    ].join("\n"),
    bodyText: `Xin chào {{learnerName}},

Limio đã nhận được thanh toán của bạn và mở quyền học ngay. Cảm ơn bạn!

Mã đơn hàng: {{orderCode}}
Nội dung: {{itemTitle}}
Số tiền: {{amountText}}
Hình thức: {{methodLabel}}
Thời điểm: {{paidAtText}}
Hạn sử dụng: {{accessText}}

{{actionLabel}}: {{actionUrl}}

Hãy giữ email này làm biên nhận. Cần hỗ trợ, bạn chỉ cần trả lời thư này và nêu mã đơn hàng.`,
    variables: [
      V.learnerName,
      { name: "orderCode", label: "Mã đơn hàng", example: "LMK3F9X2QW7A", required: true },
      { name: "itemTitle", label: "Nội dung đã mua", example: "Limio HSK4 (3.0) - Quyển 1", required: true },
      { name: "amountText", label: "Số tiền", example: "199.000 ₫", required: true },
      { name: "methodLabel", label: "Hình thức thanh toán", example: "SePay (QR, thẻ)", required: true },
      { name: "paidAtText", label: "Thời điểm thanh toán", example: "25/11/2026 16:01", required: true },
      { name: "accessText", label: "Hạn sử dụng", example: "25/11/2027", required: true },
      { name: "actionUrl", label: "Link vào học", example: "https://limio.vn/learn/hsk-4-quyen-1", required: true },
      { name: "actionLabel", label: "Chữ trên nút", example: "Vào học", required: true },
    ],
  },
  {
    key: "plan.purchase_confirmation",
    name: "Xác nhận mua gói tài khoản",
    description: "Gửi một lần khi thanh toán gói tài khoản thành công và gói đã được cấp hoặc gia hạn: cảm ơn + biên nhận.",
    category: "course",
    subject: "Limio đã nhận thanh toán gói {{planName}}",
    bodyHtml: [
      h.title("Cảm ơn thầy/cô đã nâng cấp gói!"),
      h.p("Limio đã nhận được thanh toán và mở gói <strong>{{planName}}</strong> cho tài khoản của thầy/cô."),
      `<table class="facts">
  <tr><td>Gói</td><td>{{planName}}</td></tr>
  <tr><td>Thời hạn</td><td>{{periodLabel}}</td></tr>
  <tr><td>Số tiền</td><td>{{amount}}</td></tr>
{{#if extendedUntil}}  <tr><td>Gia hạn đến</td><td>{{extendedUntil}}</td></tr>
{{else}}  <tr><td>Bắt đầu</td><td>{{startsAt}}</td></tr>
  <tr><td>Dùng đến</td><td>{{endsAt}}</td></tr>
{{/if}}</table>`,
      h.button("actionUrl", "Xem gói của tôi"),
      h.linkFallback("actionUrl"),
      h.small("Hãy giữ email này làm biên nhận. Cần hỗ trợ, thầy/cô chỉ cần trả lời thư này."),
    ].join("\n"),
    bodyText: `Limio đã nhận được thanh toán và mở gói {{planName}} cho tài khoản của thầy/cô.

Gói: {{planName}}
Thời hạn: {{periodLabel}}
Số tiền: {{amount}}
{{#if extendedUntil}}Gia hạn đến: {{extendedUntil}}{{else}}Bắt đầu: {{startsAt}}
Dùng đến: {{endsAt}}{{/if}}

Xem gói của tôi: {{actionUrl}}

Hãy giữ email này làm biên nhận. Cần hỗ trợ, thầy/cô chỉ cần trả lời thư này.`,
    variables: [
      { name: "planName", label: "Tên gói", example: "Pro", required: true },
      { name: "periodLabel", label: "Thời hạn đã mua", example: "1 năm", required: true },
      { name: "amount", label: "Số tiền", example: "990.000 ₫", required: true },
      { name: "startsAt", label: "Ngày bắt đầu (trống khi gia hạn)", example: "10:00 29/11/2026", required: false },
      { name: "endsAt", label: "Ngày dùng cuối", example: "hết ngày 29/11/2027", required: true },
      { name: "extendedUntil", label: "Gia hạn đến (chỉ có khi gia hạn)", example: "hết ngày 29/12/2027", required: false },
      { name: "actionUrl", label: "Link trang gói", example: "https://limio.vn/me/goi", required: true },
    ],
  },
  {
    key: "plan.expiring",
    name: "Nhắc gói tài khoản sắp hết hạn",
    description:
      "Gửi 14 và 3 ngày trước khi gói tài khoản hết hạn (gói cá nhân gửi chủ gói, gói tổ chức gửi quản trị tổ chức). Gói tổ chức để trống actionUrl nên không có nút mua.",
    category: "course",
    subject: "{{#if headline}}{{headline}}{{else}}Gói tài khoản Limio sắp hết hạn{{/if}}",
    bodyHtml: [
      h.title("{{#if headline}}{{headline}}{{else}}Gói tài khoản Limio sắp hết hạn{{/if}}"),
      h.p(
        "Gói <strong>{{planName}}</strong>{{#if orgName}} của tổ chức <strong>{{orgName}}</strong>{{/if}} trên Limio còn <strong>{{daysLeft}} ngày</strong>, dùng được đến hết ngày {{endsAt}}.",
      ),
      h.p("{{renewText}}"),
      `{{#if actionUrl}}${h.button("actionUrl", "Mở trang Gói tài khoản")}`,
      `${h.linkFallback("actionUrl")}{{/if}}`,
      h.small("Hết hạn, tài khoản trở về gói Miễn phí; nội dung đã tạo vẫn được giữ nguyên."),
    ].join("\n"),
    bodyText: `Gói {{planName}}{{#if orgName}} của tổ chức {{orgName}}{{/if}} trên Limio còn {{daysLeft}} ngày, dùng được đến hết ngày {{endsAt}}.

{{renewText}}
{{#if actionUrl}}
Mở trang Gói tài khoản: {{actionUrl}}
{{/if}}
Hết hạn, tài khoản trở về gói Miễn phí; nội dung đã tạo vẫn được giữ nguyên.`,
    variables: [
      { name: "headline", label: "Tiêu đề (tên gói hoặc dùng thử, số ngày)", example: "Gói Pro của thầy/cô còn 14 ngày", required: true },
      { name: "planName", label: "Tên gói", example: "Pro", required: true },
      { name: "orgName", label: "Tên tổ chức (trống với gói cá nhân)", example: "Trường THPT A", required: false },
      { name: "daysLeft", label: "Số ngày còn lại", example: "14", required: true },
      { name: "endsAt", label: "Ngày dùng cuối", example: "12/12/2026", required: true },
      { name: "renewText", label: "Câu hướng dẫn gia hạn", example: "Thầy/cô có thể gia hạn tại trang Gói tài khoản; thời gian gia hạn được cộng tiếp sau ngày hết hạn hiện tại.", required: true },
      { name: "actionUrl", label: "Link trang gói (trống với gói tổ chức)", example: "https://limio.vn/me/goi", required: false },
    ],
  },
  {
    key: "course.activated",
    name: "Đã kích hoạt bằng mã",
    description: "Gửi khi người học đổi mã kích hoạt thành công (khoá hoặc combo). Không in lại mã, không có số tiền.",
    category: "course",
    subject: "Đã kích hoạt: {{itemTitle}}",
    bodyHtml: [
      h.title("Kích hoạt thành công!"),
      hello("learnerName"),
      h.p("Mã kích hoạt của bạn đã được áp dụng. Quyền học đã sẵn sàng."),
      h.facts([
        ["Nội dung", "{{itemTitle}}"],
        ["Hạn sử dụng", "{{accessText}}"],
      ]),
      h.button("actionUrl", "{{actionLabel}}"),
      h.linkFallback("actionUrl"),
      h.small("Vì lý do an toàn, email này không in lại mã kích hoạt."),
    ].join("\n"),
    bodyText: `Xin chào {{learnerName}},

Mã kích hoạt của bạn đã được áp dụng. Quyền học đã sẵn sàng.

Nội dung: {{itemTitle}}
Hạn sử dụng: {{accessText}}

{{actionLabel}}: {{actionUrl}}

Vì lý do an toàn, email này không in lại mã kích hoạt.`,
    variables: [
      V.learnerName,
      { name: "itemTitle", label: "Nội dung đã kích hoạt", example: "Limio HSK4 (3.0) - Trọn bộ 5 quyển (5 khoá)", required: true },
      { name: "accessText", label: "Hạn sử dụng", example: "25/11/2027", required: true },
      { name: "actionUrl", label: "Link vào học", example: "https://limio.vn/me/enrollments", required: true },
      { name: "actionLabel", label: "Chữ trên nút", example: "Vào học", required: true },
    ],
  },

  // ============ GAMIFICATION ============
  {
    key: "gamification.level_up",
    name: "Lên level mới",
    description: "Gửi khi user đạt level mới.",
    category: "gamification",
    subject: "🎉 Chúc mừng! Bạn vừa đạt cấp {{newLevel}}",
    bodyHtml: [
      h.title("🎉 Bạn vừa lên cấp {{newLevel}}!"),
      hello("learnerName"),
      h.p("Nỗ lực của bạn đã được ghi nhận. Bạn vừa đạt danh hiệu <strong>{{levelTitle}}</strong>."),
      h.facts([
        ["Cấp hiện tại", "Cấp {{newLevel}}"],
        ["Danh hiệu", "{{levelTitle}}"],
        ["Tổng XP", "{{totalXp}}"],
      ]),
      h.button("profileUrl", "Xem hồ sơ của bạn"),
    ].join("\n"),
    bodyText: `Chúc mừng {{learnerName}}!

Bạn vừa đạt Cấp {{newLevel}} - {{levelTitle}}.
Tổng XP: {{totalXp}}
Hồ sơ: {{profileUrl}}`,
    variables: [
      V.learnerName,
      { name: "newLevel", label: "Cấp mới", example: "5", required: true },
      { name: "levelTitle", label: "Tên cấp", example: "Học viên chuyên cần", required: true },
      { name: "totalXp", label: "Tổng XP", example: "1250", required: true },
      { name: "profileUrl", label: "Link hồ sơ", example: "https://limio.vn/profile", required: true },
    ],
  },
  {
    key: "gamification.badge_earned",
    name: "Nhận badge mới",
    description: "Gửi khi user nhận badge.",
    category: "gamification",
    subject: "🏆 Bạn vừa nhận huy hiệu: {{badgeName}}",
    bodyHtml: [
      h.title("🏆 Huy hiệu mới: {{badgeName}}"),
      hello("learnerName"),
      h.p("Chúc mừng! Bạn vừa mở khoá một huy hiệu mới:"),
      h.note("<strong>{{badgeName}}</strong><br>{{badgeDescription}}"),
      h.button("badgesUrl", "Xem bộ sưu tập huy hiệu"),
    ].join("\n"),
    bodyText: `Xin chào {{learnerName}},

Bạn vừa nhận huy hiệu: {{badgeName}}
{{badgeDescription}}

Xem tại: {{badgesUrl}}`,
    variables: [
      V.learnerName,
      { name: "badgeName", label: "Tên huy hiệu", example: "Người mở đầu", required: true },
      { name: "badgeDescription", label: "Mô tả huy hiệu", example: "Hoàn thành bài học đầu tiên", required: true },
      { name: "badgesUrl", label: "Link bộ sưu tập", example: "https://limio.vn/profile#badges", required: true },
    ],
  },

  // ============ NOTIFICATION ============
  // ============ CENTER (lớp học có lịch) ============
  {
    key: "class.meeting_summary",
    name: "Tổng kết buổi học (cả lớp)",
    description: "Gửi cả lớp sau khi giáo viên kết thúc buổi: học gì, từ vựng, bài tập về nhà, buổi sau. Người vắng nhận thêm dòng bài cần học bù.",
    category: "class",
    subject: "Tổng kết buổi học: {{meetingLabel}} — {{courseTitle}}",
    bodyHtml: [
      hello("learnerName"),
      h.p("Tổng kết buổi <strong>{{meetingLabel}}</strong> ({{meetingDate}}), lớp {{sectionName}}."),
      "{{{makeupHtml}}}",
      "{{#if learnedHtml}}<p><strong>Hôm nay học</strong></p>{{{learnedHtml}}}{{/if}}",
      "{{#if vocabHtml}}<p><strong>Từ vựng cần ôn</strong></p>{{{vocabHtml}}}{{/if}}",
      "{{#if homeworkHtml}}<p><strong>Bài tập về nhà</strong></p>{{{homeworkHtml}}}{{/if}}",
      h.p("{{nextText}}"),
      h.button("appUrl", "Xem lại trong Limio"),
      h.small(`<a href="{{unsubscribeUrl}}">Không nhận email này nữa</a> (vẫn xem được trong ứng dụng).`),
    ].join("\n"),
    bodyText: `Chào {{learnerName}},

Tổng kết buổi {{meetingLabel}} ({{meetingDate}}), lớp {{sectionName}}.
{{makeupText}}
{{#if learnedText}}
Hôm nay học:
{{learnedText}}
{{/if}}{{#if vocabText}}
Từ vựng cần ôn:
{{vocabText}}
{{/if}}{{#if homeworkText}}
Bài tập về nhà:
{{homeworkText}}
{{/if}}
{{nextText}}

Xem lại: {{appUrl}}
Không nhận email này nữa: {{unsubscribeUrl}}`,
    variables: [
      V.learnerName,
      V.courseTitle,
      { name: "sectionName", label: "Tên lớp", example: "HSK1 tối T3 T5", required: true },
      { name: "meetingLabel", label: "Tên buổi", example: "Buổi 3: Các con số", required: true },
      { name: "meetingDate", label: "Giờ buổi học", example: "Thứ Ba 03/11/2026 18:30", required: true },
      { name: "learnedHtml", label: "Danh sách bài đã học (HTML)", example: "<ul><li>Từ vựng — Các con số</li></ul>" },
      { name: "vocabHtml", label: "Từ vựng cần ôn (HTML)", example: "<ul><li>你好 (nǐ hǎo) — xin chào</li></ul>" },
      { name: "homeworkHtml", label: "Bài tập về nhà (HTML)", example: "<ul><li>Viết 5 câu — hạn Chủ Nhật 08/11</li></ul>" },
      { name: "nextText", label: "Buổi tiếp theo", example: "Buổi tiếp theo: Thứ Ba 10/11/2026 18:30, phòng B2.", required: true },
      { name: "makeupHtml", label: "Dòng bài cần học bù (HTML, chỉ người vắng)", example: "" },
      { name: "appUrl", label: "Link vào Lịch học", example: "https://limio.vn/me/lich-hoc", required: true },
      { name: "unsubscribeUrl", label: "Link huỷ nhận email", example: "https://limio.vn/api/class-email/unsubscribe?token=abc", required: true },
    ],
  },
  {
    key: "class.student_note",
    name: "Nhận xét sau buổi học (cá nhân)",
    description: "Gửi riêng từng học viên sau khi giáo viên duyệt nhận xét. Bản nháp chưa duyệt không bao giờ được gửi.",
    category: "class",
    subject: "{{correctionLabel}}Nhận xét buổi học: {{meetingLabel}} — {{courseTitle}}",
    bodyHtml: [
      hello("learnerName"),
      h.p("Nhận xét của thầy/cô sau buổi <strong>{{meetingLabel}}</strong> ({{meetingDate}}), lớp {{sectionName}}:"),
      "{{{noteHtml}}}",
      h.button("appUrl", "Xem lại trong Limio"),
      h.small(`<a href="{{unsubscribeUrl}}">Không nhận email này nữa</a> (vẫn xem được trong ứng dụng).`),
    ].join("\n"),
    bodyText: `Chào {{learnerName}},

Nhận xét của thầy/cô sau buổi {{meetingLabel}} ({{meetingDate}}), lớp {{sectionName}}:

{{noteText}}

Xem lại: {{appUrl}}
Không nhận email này nữa: {{unsubscribeUrl}}`,
    variables: [
      V.learnerName,
      V.courseTitle,
      { name: "sectionName", label: "Tên lớp", example: "HSK1 tối T3 T5", required: true },
      { name: "meetingLabel", label: "Tên buổi", example: "Buổi 3: Các con số", required: true },
      { name: "meetingDate", label: "Giờ buổi học", example: "Thứ Ba 03/11/2026 18:30", required: true },
      { name: "noteHtml", label: "Nội dung nhận xét (HTML)", example: "<p>Em làm tốt phần so sánh.</p>", required: true },
      { name: "noteText", label: "Nội dung nhận xét (chữ)", example: "Em làm tốt phần so sánh.", required: true },
      { name: "correctionLabel", label: "Nhãn đính chính (để trống nếu không phải đính chính)", example: "Đính chính: " },
      { name: "appUrl", label: "Link vào Lịch học", example: "https://limio.vn/me/lich-hoc", required: true },
      { name: "unsubscribeUrl", label: "Link huỷ nhận email", example: "https://limio.vn/api/class-email/unsubscribe?token=abc", required: true },
    ],
  },
  {
    key: "notification.weekly_digest",
    name: "Tóm tắt tuần",
    description: "[Chưa active] Digest hàng tuần gửi cho user (Chủ Nhật).",
    category: "notification",
    subject: "Tóm tắt tuần qua của bạn trên Limio",
    bodyHtml: [
      h.title("Tóm tắt tuần của bạn"),
      hello("learnerName"),
      h.p("Đây là những gì bạn đã làm được trong tuần qua:"),
      h.facts([
        ["Bài học hoàn thành", "{{lessonsCompleted}}"],
        ["Quiz đã làm", "{{quizzesTaken}}"],
        ["XP kiếm được", "{{xpEarned}}"],
        ["Chuỗi ngày học", "{{streakDays}} ngày"],
      ]),
      h.button("dashboardUrl", "Tiếp tục học"),
    ].join("\n"),
    bodyText: `Xin chào {{learnerName}},

Tuần này: {{lessonsCompleted}} bài học, {{quizzesTaken}} quiz, {{xpEarned}} XP, chuỗi {{streakDays}} ngày.
Tiếp tục học: {{dashboardUrl}}`,
    variables: [
      V.learnerName,
      { name: "lessonsCompleted", label: "Số bài học hoàn thành", example: "5", required: true },
      { name: "quizzesTaken", label: "Số quiz đã làm", example: "3", required: true },
      { name: "xpEarned", label: "XP kiếm được trong tuần", example: "240", required: true },
      { name: "streakDays", label: "Số ngày streak hiện tại", example: "7", required: true },
      { name: "dashboardUrl", label: "Link dashboard", example: "https://limio.vn/dashboard", required: true },
    ],
  },
];

async function main() {
  let created = 0;
  let updated = 0;

  for (const tpl of TEMPLATES) {
    // Global row = organizationId NULL. Partial unique index guarantees
    // at most one such row per key, but Prisma can't represent that —
    // use findFirst + manual upsert.
    const existing = await prisma.emailTemplate.findFirst({
      where: { organizationId: null, key: tpl.key },
    });

    const data = {
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      subject: tpl.subject,
      bodyHtml: tpl.bodyHtml,
      bodyText: tpl.bodyText ?? null,
      variables: tpl.variables as unknown as Prisma.InputJsonValue,
    };

    if (existing) {
      // Only refresh metadata on rerun. Do NOT overwrite subject/body if
      // an admin has edited the global default (updatedByUserId set).
      const shouldOverwriteBody = existing.updatedByUserId === null;
      await prisma.emailTemplate.update({
        where: { id: existing.id },
        data: shouldOverwriteBody
          ? data
          : {
              name: data.name,
              description: data.description,
              category: data.category,
              variables: data.variables,
            },
      });
      updated++;
    } else {
      await prisma.emailTemplate.create({
        data: { organizationId: null, key: tpl.key, ...data },
      });
      created++;
    }
  }

  console.log(
    `Email templates: ${created} created, ${updated} updated (total ${TEMPLATES.length})`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
