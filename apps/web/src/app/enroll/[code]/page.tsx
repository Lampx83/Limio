import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@feedbackme/db";
import { previewSectionInvite } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import JoinSectionButton from "@/components/JoinSectionButton";
import { getT } from "@/lib/i18n/server";
import { htmlToPlainText } from "@/lib/richText";
import { SITE_NAME, pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * Link mời lớp thường được dán vào Zalo/Facebook. Không khai metadata riêng thì
 * bản xem trước thừa hưởng thẻ chung của site (logo Limio + khẩu hiệu), người
 * nhận không thấy mình sắp vào khoá nào. Ở đây lấy tên và ảnh bìa của chính khoá.
 *
 * Luôn noindex: link mời là của riêng một lớp, không phải trang giới thiệu khoá
 * (trang đó là /catalog/<slug>). Chỉ đọc tên khoá, mô tả và ảnh bìa — những thứ
 * vốn đã công khai ở catalog — nên không lộ gì thêm cho người chỉ có link.
 */
export async function generateMetadata(
  props: {
    params: Promise<{ code: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const code = params.code.trim().toUpperCase();
  const section = await prisma.courseSection.findUnique({
    where: { inviteCode: code },
    select: {
      name: true,
      isDefault: true,
      course: { select: { title: true, description: true, coverUrl: true } },
    },
  });
  if (!section || section.isDefault) {
    return pageMetadata({
      title: "Lời mời tham gia lớp học",
      description: `Lời mời tham gia lớp học trên ${SITE_NAME}.`,
      path: `/enroll/${code}`,
      noIndex: true,
    });
  }
  return pageMetadata({
    title: `Tham gia lớp ${section.name} — ${section.course.title}`,
    description:
      htmlToPlainText(section.course.description ?? "") ||
      `Bạn được mời tham gia lớp ${section.name} của khoá ${section.course.title} trên ${SITE_NAME}.`,
    path: `/enroll/${code}`,
    image: section.course.coverUrl,
    noIndex: true,
  });
}

export default async function EnrollByCodePage(
  props: {
    params: Promise<{ code: string }>;
  }
) {
  const params = await props.params;
  const t = await getT();
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const code = params.code.trim().toUpperCase();

  const invite = await previewSectionInvite(userId, code);

  if (!invite) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-h1">{t("catalog.invite.invalidTitle")}</h1>
        <p className="text-body text-slate-600">
          {t("catalog.invite.invalidBody")}
        </p>
      </main>
    );
  }

  // Đã ở đúng lớp này rồi — không dựng ra một nút "tham gia" chẳng làm gì, vì
  // bấm xong vẫn báo thành công và người học không hiểu vừa xảy ra chuyện gì.
  if (invite.alreadyHere) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-6 px-4 py-16 text-center">
        <div className="w-full rounded-2xl border border-token bg-[rgb(var(--surface))] p-8">
          <h1 className="text-2xl font-bold">{invite.courseTitle}</h1>
          <p className="mt-2 text-sm text-muted">
            <Bold text={t("catalog.invite.alreadyHere")} name={invite.sectionName} />
          </p>
          <Link href={`/learn/${invite.courseSlug}`} className="btn-primary mt-6 inline-block">
            {t("catalog.invite.enter")}
          </Link>
        </div>
      </main>
    );
  }

  const moving = invite.current !== null;

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <div className="w-full rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-8 text-white shadow-lg">
        <p className="text-xs font-medium uppercase tracking-wide opacity-70">
          {moving ? t("catalog.invite.moveLabel") : t("catalog.invite.joinLabel")}
        </p>
        <h1 className="mt-2 text-2xl font-bold">{invite.courseTitle}</h1>
        <p className="mt-1 text-sm opacity-90">{t("catalog.invite.section", { name: invite.sectionName })}</p>

        {/*
          Người đã ghi danh khoá này bằng đường khác — thường là qua link giới
          thiệu khoá, và khi đó họ đang nằm ở lớp mặc định. Trước đây trang vẫn
          hiện nút "Tham gia lớp học", bấm xong báo thành công nhưng lớp giữ
          nguyên: thao tác im lặng không làm gì, tệ hơn cả báo lỗi. Giờ nói rõ
          họ đang ở đâu và sắp đi đâu, rồi để họ tự quyết.
        */}
        {moving && (
          <div className="mt-4 rounded-xl bg-white/15 px-4 py-3 text-sm">
            {/* Lớp mặc định không có tên đọc lên nghe được — nó là chỗ trống,
                không phải một lớp. Nói thẳng ra thế thay vì ghép tên nó vào
                câu "bạn đang ở lớp …". */}
            {invite.current!.isDefault ? (
              <p>{t("catalog.invite.noSection")}</p>
            ) : (
              <p>
                <Bold text={t("catalog.invite.currentSection")} name={invite.current!.sectionName} />
              </p>
            )}
            <p className="mt-1 opacity-90">
              <Bold text={t("catalog.invite.moveHint")} name={invite.sectionName} />
            </p>
          </div>
        )}

        <div className="mt-6">
          <JoinSectionButton
            code={code}
            isLoggedIn={!!userId}
            mode={moving ? "move" : "join"}
          />
        </div>
      </div>
    </main>
  );
}

/** Chèn tên lớp in đậm vào chỗ `{name}` của câu đã dịch — vị trí tên khác nhau giữa các ngôn ngữ nên không ghép cứng. */
function Bold({ text, name }: { text: string; name: string }) {
  const [before, after = ""] = text.split("{name}");
  return (
    <>
      {before}
      <strong>{name}</strong>
      {after}
    </>
  );
}
