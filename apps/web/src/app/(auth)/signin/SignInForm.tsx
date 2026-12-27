"use client";

import { getSession, signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

// Build-time base path (e.g. "/limio"). Empty string when served from root.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
import { LimeSliceIcon } from "@/components/BrandIcons";
import InAppBrowserNotice from "@/components/InAppBrowserNotice";
import { markLoginStarted } from "@/lib/analytics";
import { sanitizeCallbackUrl, withCallbackUrl } from "@/lib/callbackUrl";
import { detectInAppBrowser } from "@/lib/inAppBrowser";
import { landingPathForRoles } from "@/lib/landing";

interface DemoAccount {
  email: string;
  label: string;
  roleLabel: string;
  hint: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: "lang.hocvien@feedbackme.dev",
    label: "Học viên Language",
    roleLabel: "Learner",
    hint: "Học khoá \"Tiếng Trung cơ bản (demo ngoại ngữ)\" — thử Limio Language: khung bài học, Bài luyện làm tại chỗ và mục Mục tiêu (có sẵn một mục tiêu, thẻ ôn và một câu luyện làm sai). Tạo bởi scripts/seed-language-demo-accounts.ts.",
  },
  {
    email: "lang.giangvien@feedbackme.dev",
    label: "Giảng viên Language",
    roleLabel: "Instructor",
    hint: "Đồng chủ khoá demo ngoại ngữ — thêm khối \"Bài luyện\" vào bài học ở trang khoá.",
  },
  {
    email: "giangvien.mau@feedbackme.dev",
    label: "Giảng viên Mẫu",
    roleLabel: "Instructor",
    hint: "Có khoá \"Hướng dẫn sử dụng Limio\" (nháp) và khoá \"Nhập môn Lập trình\" với 36 học viên giả — dùng để xem thử và chụp ảnh hướng dẫn.",
  },
  {
    email: "alice@feedbackme.dev",
    label: "Alice",
    roleLabel: "Instructor",
    hint: "Owner của khóa Đại số cơ bản — tạo quiz, sửa course, xem analytics.",
  },
  {
    email: "bob@feedbackme.dev",
    label: "Bob",
    roleLabel: "Learner đang học",
    hint: "Đã enroll Đại số cơ bản, hoàn thành 2/4 lesson — test resume + progress.",
  },
  {
    email: "charlie@feedbackme.dev",
    label: "Charlie",
    roleLabel: "Learner mới",
    hint: "Chưa enroll khóa nào — test luồng catalog → enroll → học.",
  },
  {
    email: "admin@feedbackme.dev",
    label: "Admin",
    roleLabel: "Admin",
    hint: "Có quyền chỉnh mọi course, gán role qua API admin.",
  },
];

const DEMO_PASSWORD = "password1234";
const SHOW_DEMO = process.env.NODE_ENV !== "production";

export default function SignInForm({
  ssoProviders,
  ssoEmailDomains,
  registerEnabled,
}: {
  ssoProviders: string[];
  /** Tên miền email của trường: gõ email thuộc đây thì chuyển sang SSO Microsoft. Rỗng = tắt. */
  ssoEmailDomains: string[];
  registerEnabled: boolean;
}) {
  const t = useT();
  const searchParams = useSearchParams();
  const callbackPath = sanitizeCallbackUrl(searchParams.get("callbackUrl"));
  const callbackUrl = `${BASE}${callbackPath}`;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "sso" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [embeddedBrowser, setEmbeddedBrowser] = useState<{ appName: string } | null>(null);
  const router = useRouter();
  const inApp = embeddedBrowser?.appName ?? "none";

  // Trang này thường được tới bằng redirect mềm từ trang cần đăng nhập khi
  // phiên đã hết/bị đăng xuất. Root layout (AppHeader) không render lại trong
  // điều hướng mềm nên vẫn hiện tên người dùng cũ — refresh để header đọc
  // lại cookie hiện tại. Chỉ refresh khi header thực sự đang hiện menu người
  // dùng (UserMenu có `data-user-menu`): vào /signin trực tiếp thì header đã
  // đúng, refresh chỉ tốn thêm một lượt render server + nháy lại cây React.
  useEffect(() => {
    if (document.querySelector("[data-user-menu]")) router.refresh();
  }, [router]);

  useEffect(() => {
    setEmbeddedBrowser(detectInAppBrowser(navigator.userAgent));
  }, []);

  // Danh sách SSO do server truyền xuống → nút có mặt ngay ở lần vẽ đầu, không
  // bật ra sau khi fetch xong và đẩy form xuống.
  const hasGoogle = ssoProviders.includes("google");
  const hasMicrosoft = ssoProviders.includes("microsoft-entra-id");
  const hasSso = hasGoogle || hasMicrosoft;
  // Đăng ký đang tắt → chỉ còn SSO: bỏ form email/mật khẩu và "Quên mật khẩu".
  // Hai ngoại lệ để không tự khoá mình ra ngoài: chưa cấu hình SSO nào (không còn
  // lối vào khác), và `?method=password` — lối vào không hiển thị trên giao diện
  // để admin/giảng viên dùng mật khẩu vẫn vào được và bật lại cài đặt.
  const showPasswordForm =
    registerEnabled || !hasSso || searchParams.get("method") === "password";

  // `?method=password` là lối vào của quản trị viên dùng mật khẩu nên không bị chuyển.
  const ssoStarted = useRef(false);
  const isSchoolEmail = (value: string) =>
    hasMicrosoft &&
    searchParams.get("method") !== "password" &&
    ssoEmailDomains.includes(value.trim().toLowerCase().split("@")[1] ?? "");

  async function startMicrosoft(emailHint?: string) {
    if (ssoStarted.current) return;
    ssoStarted.current = true;
    setStatus("sso");
    setError(null);
    markLoginStarted("microsoft", inApp);
    try {
      await signIn(
        "microsoft-entra-id",
        { callbackUrl },
        emailHint ? { login_hint: emailHint.trim() } : undefined,
      );
    } catch {
      ssoStarted.current = false;
      setStatus("error");
      setError(t("auth.signin.ssoFailed"));
    }
  }

  // Bấm Quay lại từ trang Microsoft: trình duyệt có thể khôi phục nguyên trang cũ
  // đang ở trạng thái "Đang chuyển…" — mở lại form để dùng tiếp.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      ssoStarted.current = false;
      setStatus("idle");
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function onEmailChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value;
    setEmail(value);
    // Chỉ chuyển ngay khi chính người dùng gõ hoặc dán. Trình duyệt tự điền lúc mở
    // trang mà cũng chuyển thì họ không còn cách nào vào bằng tài khoản khác.
    const { inputType } = e.nativeEvent as InputEvent;
    if (inputType?.startsWith("insert") && inputType !== "insertReplacementText" && isSchoolEmail(value)) {
      void startMicrosoft(value);
    }
  }

  async function doSignIn(emailValue: string, passwordValue: string) {
    setStatus("submitting");
    setError(null);
    markLoginStarted("password", inApp);
    const result = await signIn("credentials", {
      email: emailValue,
      password: passwordValue,
      redirect: false,
    });
    if (result?.error) {
      setStatus("error");
      setError(
        result.code === "rate_limited"
          ? t("auth.signin.rateLimited")
          : t("auth.signin.invalid"),
      );
    } else {
      // Use a hard navigation so the browser re-fetches the root layout from
      // the server. router.push() is a soft navigation that keeps the cached
      // pre-login layout alive, causing AppHeader to still show the
      // "Đăng nhập" buttons even after a successful credentials login.
      // callbackUrl đã gồm BASE (sub-path deployment).
      let target = callbackUrl;
      if (callbackPath === "/") {
        // Đích mặc định: "/" chỉ để server redirect tiếp sang dashboard theo vai
        // trò — thêm một vòng request + render đầy đủ. Hỏi session (nhẹ) rồi đi
        // thẳng; lỗi thì cứ về "/" như cũ.
        try {
          const session = await getSession();
          if (session?.user) {
            target = `${BASE}${landingPathForRoles(session.user.roles ?? [], session.user.preferredRole)}`;
          }
        } catch {}
      }
      window.location.href = target;
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSchoolEmail(email)) await startMicrosoft(email);
    else await doSignIn(email, password);
  }

  function fillDemo(emailValue: string) {
    setEmail(emailValue);
    setPassword(DEMO_PASSWORD);
  }

  async function loginAsDemo(emailValue: string) {
    setEmail(emailValue);
    setPassword(DEMO_PASSWORD);
    await doSignIn(emailValue, DEMO_PASSWORD);
  }

  return (
    <main className="relative min-h-[calc(100vh-65px)] overflow-hidden">
      <div className="absolute inset-x-0 top-0 -z-10 h-[420px] bg-brand-gradient-soft" aria-hidden />
      <div className="absolute inset-0 -z-10 bg-hero-grid opacity-40" style={{ backgroundSize: "24px 24px" }} aria-hidden />

      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[1fr_minmax(380px,420px)] lg:py-20">
        {/* Left — pitch */}
        <div className="hidden flex-col justify-center lg:flex">
          <span className="chip-brand w-max">{t("auth.signin.chip")}</span>
          <h1 className="mt-4 h-display text-4xl font-bold leading-tight">
            {t("auth.signin.pitchTitle")} <span className="text-gradient">Limio</span>
          </h1>
          <p className="mt-4 max-w-md text-muted">
            {t("auth.signin.pitchBody")}
          </p>
          <ul className="mt-8 space-y-3 text-sm">
            {[
              t("auth.signin.pitch1"),
              t("auth.signin.pitch2"),
              t("auth.signin.pitch3"),
            ].map((line) => (
              <li key={line} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-success-100 text-success-700">
                  ✓
                </span>
                <span className="text-muted">{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right — form */}
        <div className="mx-auto w-full max-w-md animate-fade-in-up">
          {embeddedBrowser && (
            <div className="mb-4">
              <InAppBrowserNotice appName={embeddedBrowser.appName} />
            </div>
          )}
          <div className="card shadow-card-hover">
            <div className="text-center">
              <LimeSliceIcon className="mx-auto h-14 w-14 drop-shadow-md" />
              <h1 className="mt-4 h-display text-2xl font-bold">{t("auth.signIn")}</h1>
              <p className="mt-1 text-sm text-muted">
                {t("auth.signin.subtitle")}
              </p>
            </div>

            {hasSso && (
              <div className="mt-6 space-y-2">
                {hasGoogle && (
                  <button
                    type="button"
                    onClick={() => {
                      markLoginStarted("google", inApp);
                      void signIn("google", { callbackUrl });
                    }}
                    className="btn-secondary flex w-full items-center justify-center gap-2"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      aria-hidden
                    >
                      <path
                        fill="#4285F4"
                        d="M22.5 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.15-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.85 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18A10.99 10.99 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94l3.67-2.84z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.67 2.84C6.71 7.31 9.14 5.38 12 5.38z"
                      />
                    </svg>
                    {t("auth.signin.google")}
                  </button>
                )}
                {hasMicrosoft && (
                  <button
                    type="button"
                    onClick={() => void startMicrosoft()}
                    disabled={status === "sso"}
                    className="btn-secondary flex w-full items-center justify-center gap-2"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/hust-logo.webp"
                      alt=""
                      aria-hidden
                      width={81}
                      height={16}
                      className="h-4 w-auto"
                    />
                    {t("auth.signin.microsoft")}
                  </button>
                )}
                {showPasswordForm && (
                  <div className="relative my-2">
                    <div className="absolute inset-0 flex items-center" aria-hidden>
                      <span className="w-full border-t border-base-200" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-white px-2 text-faint">{t("auth.signin.or")}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {showPasswordForm && (
              <form onSubmit={onSubmit} className={hasSso ? "space-y-4" : "mt-6 space-y-4"}>
                <div>
                  <label className="label" htmlFor="email">{t("auth.email")}</label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={onEmailChange}
                    onBlur={() => {
                      if (isSchoolEmail(email)) void startMicrosoft(email);
                    }}
                    required
                    autoComplete="email"
                    className="input mt-1.5"
                    placeholder={t("auth.emailPlaceholder")}
                  />
                  {status === "sso" && (
                    <p role="status" className="mt-1.5 text-sm text-muted">
                      {t("auth.signin.ssoRedirecting")}
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="label" htmlFor="password">{t("auth.password")}</label>
                    <Link href="/reset-request" className="text-xs link">
                      {t("auth.forgotPasswordQ")}
                    </Link>
                  </div>
                  <div className="relative mt-1.5">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      className="input w-full pr-12"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-xs text-neutral-500 hover:text-neutral-700"
                    >
                      {showPassword ? t("auth.hide") : t("auth.show")}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={status === "submitting" || status === "sso"}
                  className="btn-primary w-full"
                >
                  {status === "submitting" ? t("auth.processing") : t("auth.signIn")}
                </button>
                {error && (
                  <div className="rounded-lg border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700">
                    {error}
                  </div>
                )}
              </form>
            )}

            {registerEnabled && (
              <p className="mt-6 text-center text-sm text-muted">
                {t("auth.signin.noAccountQ")}{" "}
                <Link href={withCallbackUrl("/register", callbackPath)} className="link font-medium">
                  {t("auth.register")}
                </Link>
              </p>
            )}
          </div>

          {SHOW_DEMO && (
            <section className="mt-6 rounded-2xl border border-accent-200 bg-accent-50 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-500 text-xs font-bold text-white">
                                  </span>
                <h2 className="text-sm font-semibold text-accent-900">
                  Tài khoản demo (dev only)
                </h2>
              </div>
              <p className="mt-2 text-xs text-accent-800">
                Mật khẩu chung:{" "}
                <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono">
                  {DEMO_PASSWORD}
                </code>
              </p>
              <ul className="mt-3 space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <li
                    key={acc.email}
                    className="rounded-lg border border-accent-200 bg-white p-3 text-sm"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-semibold">{acc.label}</span>
                        <span className="ml-2 chip">{acc.roleLabel}</span>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => fillDemo(acc.email)}
                          className="btn-ghost btn-sm"
                        >
                          Điền
                        </button>
                        <button
                          type="button"
                          onClick={() => loginAsDemo(acc.email)}
                          disabled={status === "submitting"}
                          className="btn-primary btn-sm"
                        >
                          Vào
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 font-mono text-xs text-faint">{acc.email}</p>
                    <p className="mt-1 text-xs text-muted">{acc.hint}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
