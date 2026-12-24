/**
 * Phát hiện trình duyệt nhúng bên trong app chat/mạng xã hội (Zalo, Messenger,
 * Instagram, TikTok, WeChat, Line...). Google chặn đăng nhập OAuth từ các
 * webview này ("disallowed_useragent") nên đăng nhập sẽ luôn thất bại dù thử
 * lại bao nhiêu lần — cần phát hiện sớm để hướng dẫn mở bằng trình duyệt thật.
 *
 * Thuần, chạy được cả server (đọc header user-agent) lẫn client
 * (navigator.userAgent) — không phụ thuộc DOM/Node API nào.
 */
export interface InAppBrowserInfo {
  appName: string;
}

const PATTERNS: Array<[RegExp, string]> = [
  [/zalo/i, "Zalo"],
  [/FBAN|FBAV|FB_IAB|FBSV/i, "Facebook"],
  [/\bMessenger\b/i, "Messenger"],
  [/Instagram/i, "Instagram"],
  [/musical_ly|TikTok|BytedanceWebview/i, "TikTok"],
  [/Line\//i, "Line"],
  [/MicroMessenger/i, "WeChat"],
];

export function detectInAppBrowser(ua: string | null | undefined): InAppBrowserInfo | null {
  if (!ua) return null;
  for (const [pattern, appName] of PATTERNS) {
    if (pattern.test(ua)) return { appName };
  }
  return null;
}

/** iPhone/iPad từ iOS 17 mở được Safari bằng `x-safari-https://`. Máy khác trả null: chỉ còn cách sao chép liên kết. */
export function safariLink(ua: string | null | undefined, href: string): string | null {
  const ios = /(?:iPhone|iPad|iPod).*? OS (\d+)_/.exec(ua ?? "");
  if (!ios || Number(ios[1]) < 17 || !href.startsWith("https://")) return null;
  return `x-safari-${href}`;
}
