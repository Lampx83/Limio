import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { withSentryConfig } from "@sentry/nextjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  // Sub-path prefix when served behind a reverse proxy (e.g. /limio).
  // Baked in at build time via Docker build-arg NEXT_PUBLIC_BASE_PATH.
  // Leave empty ("") to serve from the domain root.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  transpilePackages: [
    "@feedbackme/core-lms",
    "@feedbackme/core-feedback",
    "@feedbackme/core-gamification",
    "@feedbackme/db",
    "@feedbackme/shared-types",
  ],
  // Next 15.5 chỉ giữ 10 MB đầu của thân yêu cầu khi có middleware; phần sau bị cắt nên
  // mọi tệp tải lên > 10 MB hỏng với "Failed to parse body as FormData". Mức này phải lớn
  // hơn tệp lớn nhất mà các route cho phép (SCORM, H5P, bài nộp: 200 MB) cộng phần đóng
  // gói multipart. Giới hạn thật của từng loại tệp vẫn do route tự kiểm.
  experimental: { middlewareClientMaxBodySize: "210mb" },
  // Bản web trình chiếu giới thiệu hệ thống: file tĩnh ở public/gioi-thieu/.
  // Next không tự map thư mục → index.html nên rewrite tường minh.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/gioi-thieu", destination: "/gioi-thieu/index.html" }],
    };
  },
  serverExternalPackages: ["@prisma/client", "bcryptjs", "sharp"],
  outputFileTracingRoot: resolve(__dirname, "../../"),
  // pdfkit (dùng bởi @react-pdf/renderer) nạp phông chuẩn bằng
  // createRequire(import.meta.url)("#standard-fonts/…") nên bước dò file của
  // Next bỏ sót; thiếu chúng thì route chứng nhận PDF lỗi ngay khi nạp trên bản
  // standalone (dev vẫn chạy vì có đủ node_modules).
  //
  // Lấy cả thư mục con chunks/ vì các file phông require tiếp sang đó.
  //
  // Giữ glob HẸP như dưới: glob node_modules/** trong pnpm workspace làm hết
  // heap Node ở bước "Collecting build traces". Prisma query engine vì thế được
  // chép riêng ở stage `prisma-engine` trong Dockerfile.
  outputFileTracingIncludes: {
    "/api/certificates/**": [
      "../../node_modules/.pnpm/pdfkit@*/node_modules/pdfkit/js/standard-fonts/**/*.cjs",
    ],
  },
};

// Upload source map lên Sentry chỉ khi có SENTRY_AUTH_TOKEN (+ SENTRY_ORG /
// SENTRY_PROJECT) lúc build. Thiếu token: không sinh/upload source map, không
// tạo release — build phải chạy bình thường. Thiếu DSN cũng không sao: các file
// sentry.*.config / instrumentation-client chỉ init khi có DSN lúc chạy.
const hasSentryAuthToken = Boolean(process.env.SENTRY_AUTH_TOKEN);

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !hasSentryAuthToken },
  release: { create: hasSentryAuthToken, finalize: hasSentryAuthToken },
  // Lỗi của plugin (mạng, token sai...) chỉ cảnh báo, không làm fail build.
  errorHandler: (err) => {
    console.warn("[sentry] build plugin error (ignored):", err.message);
  },
});
