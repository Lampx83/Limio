import type { Metadata } from "next";
import IdiomsLanding from "@/components/IdiomsLanding";
import JsonLd from "@/components/JsonLd";
import { bookFileKey } from "@/lib/books";
import { pickIdiomsVideos } from "@/lib/idiomsMedia";
import { resolveKey } from "@/lib/storage-serve";
import {
  IDIOMS_COPY,
  IDIOMS_LANDING_LANGUAGES,
  IDIOMS_SHARE_IMAGE,
  IDIOMS_SLUG,
  idiomsLandingPath,
  resolveIdiomsLang,
  type IdiomsLang,
} from "@/lib/idiomsLanding";
import { SITE_URL, absoluteUrl, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

// Trang giới thiệu khoá English Idioms; khoá nằm ở /catalog/english-idioms, sách lật ở /read/english-idioms.
type Props = { searchParams: Promise<{ lang?: string | string[] }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const lang = resolveIdiomsLang(searchParams.lang);
  const c = IDIOMS_COPY[lang];
  return pageMetadata({
    title: c.metaTitle,
    description: c.metaDescription,
    // Mỗi bản ngôn ngữ canonical về chính nó và khai hreflang cho bản kia. Trước đây bản ?lang=vi canonical về
    // bản tiếng Anh, nên người tìm "học thành ngữ tiếng Anh" không bao giờ gặp trang tiếng Việt.
    path: idiomsLandingPath(lang),
    languages: IDIOMS_LANDING_LANGUAGES,
    image: IDIOMS_SHARE_IMAGE,
    locale: lang === "vi" ? "vi_VN" : "en_US",
  });
}

/**
 * WebPage trỏ vào Course của trang khoá (cùng `@id`), không khai Course thứ hai: Course thiếu giá, lịch… sẽ bị
 * Search Console báo lỗi. Thành ngữ mẫu khai thành DefinedTermSet để Google hiểu trang dạy những cụm từ nào.
 */
function landingJsonLd(lang: IdiomsLang) {
  const c = IDIOMS_COPY[lang];
  const url = absoluteUrl(idiomsLandingPath(lang));
  const inLanguage = lang === "vi" ? "vi-VN" : "en";
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: c.metaTitle,
      description: c.metaDescription,
      inLanguage,
      image: absoluteUrl(IDIOMS_SHARE_IMAGE),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${absoluteUrl(`/catalog/${IDIOMS_SLUG}`)}#course` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@context": "https://schema.org",
      "@type": "DefinedTermSet",
      "@id": `${url}#idioms`,
      name: c.tasteTitle,
      inLanguage,
      hasDefinedTerm: c.taste.map((x) => ({
        "@type": "DefinedTerm",
        name: x.idiom,
        description: x.mean,
      })),
    },
  ];
}

/** Máy chủ này có video của sách lật trong kho không; hỏi kho tối đa 10 phút một lần, lỗi kho thì coi như không. */
let stored: { at: number; yes: boolean } | null = null;
async function hasStoredVideos(): Promise<boolean> {
  if (!stored || Date.now() - stored.at > 600_000) {
    const yes = await resolveKey(bookFileKey("english-idioms", "videos/song1.mp4")).then(Boolean, () => false);
    stored = { at: Date.now(), yes };
  }
  return stored.yes;
}

export default async function EnglishIdiomsPage(props: Props) {
  const searchParams = await props.searchParams;
  const lang = resolveIdiomsLang(searchParams.lang);
  const videos = pickIdiomsVideos(Math.random, await hasStoredVideos());
  return (
    <IdiomsLanding lang={lang} videos={videos}>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: lang === "vi" ? "Trang chủ" : "Home", path: "/" },
            { name: "English Idioms", path: idiomsLandingPath(lang) },
          ]),
          ...landingJsonLd(lang),
        ]}
      />
    </IdiomsLanding>
  );
}
