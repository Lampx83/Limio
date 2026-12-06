import type { Metadata } from "next";
import IdiomsLanding from "@/components/IdiomsLanding";
import JsonLd from "@/components/JsonLd";
import { IDIOMS_COPY, resolveIdiomsLang } from "@/lib/idiomsLanding";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

// Trang giới thiệu khoá English Idioms; khoá nằm ở /catalog/english-idioms, sách lật ở /read/english-idioms.
type Props = { searchParams: { lang?: string | string[] } };

export function generateMetadata({ searchParams }: Props): Metadata {
  const lang = resolveIdiomsLang(searchParams.lang);
  const c = IDIOMS_COPY[lang];
  return pageMetadata({
    title: c.metaTitle,
    description: c.metaDescription,
    // Canonical về bản gốc, không kèm ?lang: hai ngôn ngữ cùng một trang.
    path: "/english-idioms",
    image: "/brand/idioms/book1-cover.jpg",
    locale: lang === "vi" ? "vi_VN" : "en_US",
  });
}

export default function EnglishIdiomsPage({ searchParams }: Props) {
  const lang = resolveIdiomsLang(searchParams.lang);
  return (
    <IdiomsLanding lang={lang}>
      <JsonLd data={[breadcrumbJsonLd([{ name: lang === "vi" ? "Trang chủ" : "Home", path: "/" }, { name: "English Idioms", path: "/english-idioms" }])]} />
    </IdiomsLanding>
  );
}
