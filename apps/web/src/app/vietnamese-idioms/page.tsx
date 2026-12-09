import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import VietnameseIdiomsLanding from "@/components/VietnameseIdiomsLanding";
import { VI_IDIOMS_COPY as c, VI_IDIOMS_PATH, VI_IDIOMS_SHARE_IMAGE, VI_IDIOMS_SLUG } from "@/lib/vietnameseIdiomsLanding";
import { SITE_URL, absoluteUrl, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

// Trang giới thiệu khoá Vietnamese Idioms; khoá ở /catalog/vietnamese-idioms (cùng khuôn /english-idioms).
export function generateMetadata(): Metadata {
  return pageMetadata({
    title: c.metaTitle,
    description: c.metaDescription,
    path: VI_IDIOMS_PATH,
    image: VI_IDIOMS_SHARE_IMAGE,
    locale: "vi_VN",
  });
}

/** WebPage trỏ vào Course của trang khoá (cùng `@id`, không khai Course thứ hai) và DefinedTermSet các thành ngữ mẫu. */
function landingJsonLd() {
  const url = absoluteUrl(VI_IDIOMS_PATH);
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: c.metaTitle,
      description: c.metaDescription,
      inLanguage: "vi-VN",
      image: absoluteUrl(VI_IDIOMS_SHARE_IMAGE),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${absoluteUrl(`/catalog/${VI_IDIOMS_SLUG}`)}#course` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@context": "https://schema.org",
      "@type": "DefinedTermSet",
      "@id": `${url}#idioms`,
      name: c.tasteTitle,
      inLanguage: "vi-VN",
      hasDefinedTerm: c.taste.map((x) => ({ "@type": "DefinedTerm", name: x.idiom, description: x.mean })),
    },
  ];
}

export default function VietnameseIdiomsPage() {
  return (
    <VietnameseIdiomsLanding>
      <JsonLd data={[breadcrumbJsonLd([{ name: "Trang chủ", path: "/" }, { name: "Vietnamese Idioms", path: VI_IDIOMS_PATH }]), ...landingJsonLd()]} />
    </VietnameseIdiomsLanding>
  );
}
