import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./xmas.css";
import "katex/dist/katex.min.css";
import AppHeader from "@/components/AppHeader";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import Toaster from "@/components/Toaster";
import { Providers } from "@/components/Providers";
import Footer from "@/components/Footer";
import FooterGate from "@/components/FooterGate";
import LoginTracker from "@/components/LoginTracker";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import FeedbackHub from "@/components/FeedbackHub";
import { AiTokensPageProvider } from "@/components/AiTokensPageContext";
import XmasDecor from "@/components/xmas/XmasDecor";
import HolidayDecor from "@/components/holiday/HolidayDecor";
import { getAiTokensPageLocked, getXmasOn } from "@/lib/site-settings";
import { getEnv } from "@/lib/env";
import { headers } from "next/headers";
import { getUiLang } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import SpaceFooter from "@/components/SpaceFooter";
import { getSpaceForPath, toBrand } from "@/lib/space/resolve";
import { themeCssFor } from "@/lib/space/theme";
import {
  DEFAULT_OG_IMAGE,
  SITE_DESCRIPTION,
  SITE_LOCALE,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
  absoluteUrl,
} from "@/lib/seo";

// Mọi font lưu sẵn trong repo (giấy phép OFL đi kèm, đã cắt còn latin + tiếng Việt), không dùng next/font/google: lúc build
// Google thỉnh thoảng trả đường dẫn không có đuôi .woff2 và build hỏng (19/12/2026 hỏng hai lượt liền). Có test chặn.
// Tên font phải đúng là "Inter" vì globals.css và tailwind.config.ts gọi thẳng tên này.
const inter = localFont({
  src: "../assets/fonts/Inter-Variable.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
  declarations: [{ prop: "font-family", value: "Inter" }],
});

// Font tròn, mềm cho tagline "Learn in Flow" / "Teach in Flow" ở header.
const nunito = localFont({
  src: [
    { path: "../assets/fonts/Nunito-400.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/Nunito-400-italic.woff2", weight: "400", style: "italic" },
  ],
  display: "swap",
  variable: "--font-script",
});

// Font của slide Limio-Live (không chân, thiết kế riêng cho dấu tiếng Việt). preload: false để
// các trang khác không phải tải; trình duyệt chỉ nạp file font khi một slide dùng đến. Tiêu đề slide cũng dùng font này ở
// mọi giao diện: Lexend (từng dùng cho tiêu đề nền tối) vẽ sai Đ, đ, ạ, ộ ở độ đậm 800.
const slideBody = localFont({
  src: [
    { path: "../components/lesson/fonts/BeVietnamPro-400.woff2", weight: "400", style: "normal" },
    { path: "../components/lesson/fonts/BeVietnamPro-600.woff2", weight: "600", style: "normal" },
    { path: "../components/lesson/fonts/BeVietnamPro-700.woff2", weight: "700", style: "normal" },
    { path: "../components/lesson/fonts/BeVietnamPro-800.woff2", weight: "800", style: "normal" },
  ],
  display: "swap",
  variable: "--font-bvp",
  preload: false,
});

// Root layout chứa Footer (gọi getSiteSettings → Prisma). Force-dynamic để
// tránh Next thử SSG mọi page và đập vào DB trong lúc build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  // Mọi URL tương đối trong metadata (canonical, ảnh OG) được Next resolve dựa
  // trên cái này. Thiếu nó thì OG image ra đường dẫn tương đối và Facebook/Zalo
  // không render được thumbnail khi ai đó chia sẻ link khoá học.
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    // Trang con chỉ cần khai tên riêng; hậu tố thương hiệu tự gắn vào.
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // Mã xác minh Search Console (thẻ HTML) — đọc lúc chạy, đặt trong `.env.prod`
  // của từng máy vì mỗi domain là một property riêng. Không đặt thì không xuất thẻ.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION }
      : undefined,
  },
  keywords: [
    "Limio",
    "học trực tuyến",
    "khoá học online",
    "học HSK online",
    "học tiếng Trung",
    "học lập trình",
    "khoa học dữ liệu",
    "nền tảng học tập",
    "e-learning",
    "LMS",
    "phản hồi cá nhân hoá",
  ],
  // KHÔNG đặt `alternates.canonical` ở đây: metadata layout được mọi trang con
  // kế thừa, nên mỗi trang không tự khai canonical sẽ tự nhận mình là trang chủ.
  // Canonical của "/" nằm trong app/page.tsx.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: SITE_LOCALE,
    url: absoluteUrl("/"),
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: absoluteUrl(DEFAULT_OG_IMAGE), width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [absoluteUrl(DEFAULT_OG_IMAGE)],
  },
  // KHÔNG khai `robots` ở layout gốc: nó kế thừa xuống mọi trang, kể cả /signin
  // hay /thi — tuyên bố "index, follow" cho những trang đó là đá nhau với
  // `X-Robots-Tag: noindex` mà middleware đặt. Trang công khai tự khai qua
  // `pageMetadata`; trang riêng tư dùng `NOINDEX` ở layout khu vực.
  // Số điện thoại trong nội dung bài học không nên bị Safari tự biến thành link.
  formatDetection: { telephone: false, address: false, email: false },
  icons: {
    // SVG favicon — Next.js automatically prepends basePath so the <link>
    // tag will reference /limio/favicon.svg when basePath=/limio.
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

// Dark mode disabled — clear any legacy `dark` class + stored preference left
// over from users who had dark/system theme enabled before. Runs pre-hydration
// so the page never flashes dark for returning users. Keep the script (instead
// of deleting outright) until next release cycle so it cleans up persisted
// localStorage state for all visitors at least once.
const NO_FLASH_SCRIPT = `
(function() {
  try {
    document.documentElement.classList.remove('dark');
    localStorage.removeItem('fbm-theme');
  } catch (e) {}
})();
`.trim();

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const aiTokensPageUnlocked = !(await getAiTokensPageLocked().catch(() => true));
  // SPACE: trang thuộc space của trường/dự án (middleware gắn x-space-path) ⇒ đổi màu, logo, chân trang theo space.
  const spacePath = (await headers()).get("x-space-path");
  const space = spacePath ? await getSpaceForPath(spacePath) : null;
  const spaceBrand = space ? toBrand(space) : null;
  // Giao diện Giáng sinh: trang của space giữ nguyên thương hiệu riêng nên không áp.
  const xmas = !space && (await getXmasOn().catch(() => false));
  // I18N: ngôn ngữ giao diện (cookie chọn tay > course.language của khoá đang xem > vi).
  const uiLang = await getUiLang();

  return (
    <html lang={uiLang} data-season={xmas ? "xmas" : undefined} className={`${inter.variable} ${nunito.variable} ${slideBody.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <GoogleAnalytics
          measurementIds={[
            getEnv().NEXT_PUBLIC_GA_MEASUREMENT_ID,
            getEnv().NEXT_PUBLIC_GA_MEASUREMENT_ID_ALL,
          ]}
        />
        {space && <style>{themeCssFor(space)}</style>}
        <Providers>
          <I18nProvider lang={uiLang}>
          <AiTokensPageProvider unlocked={aiTokensPageUnlocked}>
          <ImpersonationBanner />
          <div data-print-hide data-app-chrome className="sticky top-0 z-30">
            {xmas && <XmasDecor />}
            <AppHeader space={spaceBrand} xmas={xmas} />
          </div>
          <div data-app-content className="flex flex-1 flex-col">{children}</div>
          <FooterGate>{spaceBrand ? <SpaceFooter space={spaceBrand} /> : <Footer />}</FooterGate>
          <LoginTracker />
          <Toaster />
          <FeedbackHub />
          {!space && <HolidayDecor />}
          </AiTokensPageProvider>
          </I18nProvider>
        </Providers>
      </body>
    </html>
  );
}
