import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { getLiveDeckByShareCode, getOrganizationSlideBrandForUser, isLiveDeckPrintBlocked } from "@feedbackme/core-lms";
import { resolveEffectiveBrand } from "@/lib/limioLiveBrand";
import { toPublicSlides } from "@/lib/limioLiveShare";
import { getT } from "@/lib/i18n/server";
import PrintBlock from "@/components/lesson/PrintBlock";
import SharedDeckView from "./SharedDeckView";

// Link xem chỉ đọc của bài giảng Limio-Live: ai có link cũng xem được, không cần đăng nhập. Luôn đọc mới từ DB
// (không cache) để tắt chia sẻ hay tạo link mới có hiệu lực ngay lập tức.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const deck = await getLiveDeckByShareCode(params.code, prisma);
  return {
    // Layout gốc tự gắn hậu tố "| Limio".
    title: deck ? deck.title : "Không tìm thấy bài giảng",
    // Link riêng gửi tay, không phải trang công khai cho công cụ tìm kiếm.
    robots: { index: false, follow: false },
  };
}

export default async function SharedLiveDeckPage(props: Props) {
  const params = await props.params;
  const deck = await getLiveDeckByShareCode(params.code, prisma);
  if (!deck) notFound();

  // Tính sẵn thương hiệu thực sự áp cho bài (của bài hoặc của trường chủ bài) ở máy chủ, chỉ gửi kết quả ra trình duyệt.
  const org = deck.brandOff ? null : await getOrganizationSlideBrandForUser(deck.userId, prisma);
  const brand = resolveEffectiveBrand({
    deckBrand: deck.brand,
    brandOff: deck.brandOff,
    orgBrand: org?.slideBrand,
    orgLogoUrl: org?.logoUrl,
    deckTemplate: deck.brandTemplate,
  }).brand;

  // Bài giảng gắn vào bài học của khoá bật "Học liệu có bản quyền": không nút "Tải PDF" và in ra trang trắng
  // (docs/tieu-chi/chan-in-hoc-lieu-ban-quyen.md, AC4). Link vẫn mở cho ai có mã, như trước.
  const printBlocked = await isLiveDeckPrintBlocked(deck.id, prisma);
  const tx = printBlocked ? await getT() : null;

  return (
    <>
    {printBlocked && tx && <PrintBlock message={tx("learn.print.blockedStrip")} />}
    <SharedDeckView
      deckId={deck.id}
      motif={deck.motif}
      language={deck.language}
      imageFrame={deck.imageFrame}
      title={deck.title}
      ownerName={deck.ownerName}
      theme={deck.theme}
      brand={brand}
      slides={toPublicSlides(deck.slides)}
      allowPdf={!printBlocked}
    />
    </>
  );
}
