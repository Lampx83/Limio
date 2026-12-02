import { BackButton } from "@/components/ui";
import { LEGAL_DRAFT, LEGAL_EMAIL, LEGAL_UPDATED } from "@/lib/legal";

/** Khung chung cho trang pháp lý: tiêu đề, dải "bản nháp" (nếu còn), nội dung, mục liên hệ. */
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <BackButton fallbackHref="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline" />
      <h1 className="h-display text-3xl font-bold sm:text-4xl">{title}</h1>
      <p className="mt-1 text-sm text-faint">Cập nhật lần cuối: {LEGAL_UPDATED}</p>
      {LEGAL_DRAFT && (
        <div className="banner-warning mt-4">
          <p>Văn bản này đang chờ rà soát pháp lý và có thể được điều chỉnh trước khi áp dụng chính thức.</p>
        </div>
      )}
      <div className="mt-6 space-y-3 leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
        {children}
      </div>
      <h2 className="mt-8 text-xl font-semibold">Liên hệ</h2>
      <p className="mt-2">
        {LEGAL_EMAIL ? (
          <>
            Mọi thắc mắc về văn bản này, vui lòng gửi email tới{" "}
            <a className="link" href={`mailto:${LEGAL_EMAIL}`}>
              {LEGAL_EMAIL}
            </a>
            , hoặc dùng mục “Góp ý” trong ứng dụng.
          </>
        ) : (
          <>Mọi thắc mắc về văn bản này, vui lòng dùng mục “Góp ý” trong menu của ứng dụng.</>
        )}
      </p>
    </main>
  );
}
