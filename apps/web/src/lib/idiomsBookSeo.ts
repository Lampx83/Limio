/**
 * Metadata và JSON-LD của các trang công khai `/english-idioms/book-<n>` và `/english-idioms/book-<n>/<thành ngữ>`.
 * Hàm thuần: dữ liệu bài đã đọc sẵn (xem `idiomsBooksData.ts`), nên test được không cần DB.
 *
 * Chỉ có bản tiếng Anh (sách Anh–Anh), nên không khai hreflang. Không bịa số liệu: số cụm, số bài đều đếm từ dữ liệu thật.
 */
import type { Metadata } from "next";
import { IDIOMS_TEAM } from "./idiomsAuthors";
import type { BookIdiom } from "./idiomsBookParse";
import { idiomPath, idiomSlug, idiomsBookPath } from "./idiomsBooks";
import { IDIOMS_LANDING_PATH, IDIOMS_SHARE_IMAGE, IDIOMS_SLUG, idiomsCoverPage } from "./idiomsLanding";
import { SITE_URL, absoluteUrl, breadcrumbJsonLd, fitTitle, pageMetadata, truncateForMeta } from "./seo";

export type BookLesson = {
  /** Số thứ tự bài trong khoá. */
  lesson: number;
  lessonId: string;
  title: string;
  /** ISO. */
  updatedAt: string;
  idioms: BookIdiom[];
};
export type IdiomsBook = { n: number; title: string; updatedAt: string | null; lessons: BookLesson[] };

/** Thêm dấu chấm cuối nghĩa nếu chưa có dấu câu (một số nghĩa đã kết thúc bằng «?» hay «!»). */
export const endSentence = (t: string): string => (/[.!?]$/.test(t) ? t : `${t}.`);
/** «To save money…» → «to save money…» khi nghĩa được ghép vào giữa câu; chỉ hạ chữ hoa của vài từ mở đầu thường gặp, không đụng tên riêng hay «I». */
export const midSentence = (t: string): string => t.replace(/^(To|A|An|The|That|Where|When)(?= [a-z])/, (w) => w.toLowerCase());

export const idiomsBookCount = (b: IdiomsBook): number => b.lessons.reduce((sum, l) => sum + l.idioms.length, 0);
export const idiomsBookHeading = (b: IdiomsBook): string => `English Idioms Book ${b.n}: ${b.title}`;
/** Bìa dùng làm ảnh chia sẻ: Book 1 giữ bìa riêng, Book 2+ dùng trang bìa đã dựng của sách lật. */
export const idiomsBookImage = (n: number): string => (n === 1 ? IDIOMS_SHARE_IMAGE : (idiomsCoverPage(n) ?? IDIOMS_SHARE_IMAGE));

const COURSE_ID = () => `${absoluteUrl(`/catalog/${IDIOMS_SLUG}`)}#course`;

export function bookMetadata(b: IdiomsBook): Metadata {
  const all = b.lessons.flatMap((l) => l.idioms);
  const names = all.slice(0, 4).map((i) => i.name).join(", ");
  return pageMetadata({
    title: `${idiomsBookHeading(b)} (${all.length} idioms)`,
    description: `Meanings, pronunciation and example sentences for all ${all.length} idioms in Book ${b.n} of the English Idioms course: ${names} and more.`,
    path: idiomsBookPath(b.n),
    image: idiomsBookImage(b.n),
    locale: "en_US",
    modifiedTime: b.updatedAt,
  });
}

export function idiomMetadata(b: IdiomsBook, x: BookIdiom): Metadata {
  // Người tìm gõ «… meaning», «… origin», «… examples»: chỉ hứa «origin» khi trang thật có mục nguồn gốc.
  const what = x.origin ? "meaning, origin and examples" : "meaning and example sentences";
  const name = x.name.charAt(0).toUpperCase() + x.name.slice(1);
  const example = x.examples[0] ? ` Example: “${x.examples[0]}”` : "";
  return pageMetadata({
    title: `${name}: ${what}`,
    headTitle: fitTitle(`${name}: ${what} | Limio`, `${name}: ${what}`, `${name}: meaning and examples`),
    description: truncateForMeta(`“${x.name}” means ${midSentence(endSentence(x.meaning))}${example}${x.origin ? " See where the phrase comes from." : ""}`),
    path: idiomPath(b.n, idiomSlug(x.anchor)),
    image: idiomsBookImage(b.n),
    locale: "en_US",
    modifiedTime: b.updatedAt,
  });
}

export function bookJsonLd(b: IdiomsBook) {
  const url = absoluteUrl(idiomsBookPath(b.n));
  const all = b.lessons.flatMap((l) => l.idioms);
  return [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "English Idioms", path: IDIOMS_LANDING_PATH },
      { name: `Book ${b.n}`, path: idiomsBookPath(b.n) },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "Book",
      "@id": `${url}#book`,
      name: idiomsBookHeading(b),
      url,
      inLanguage: "en",
      isAccessibleForFree: true,
      image: absoluteUrl(idiomsBookImage(b.n)),
      description: `${all.length} English idioms with meanings, pronunciation and example sentences.`,
      author: { "@type": "Organization", name: IDIOMS_TEAM },
      publisher: { "@id": `${SITE_URL}/#organization` },
      isPartOf: { "@id": COURSE_ID() },
      ...(b.updatedAt ? { dateModified: new Date(b.updatedAt).toISOString() } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": `${url}#idioms`,
      name: `Idioms in ${idiomsBookHeading(b)}`,
      numberOfItems: all.length,
      itemListElement: all.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: absoluteUrl(idiomPath(b.n, idiomSlug(x.anchor))) })),
    },
  ];
}

export function idiomJsonLd(b: IdiomsBook, x: BookIdiom) {
  const url = absoluteUrl(idiomPath(b.n, idiomSlug(x.anchor)));
  return [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "English Idioms", path: IDIOMS_LANDING_PATH },
      { name: `Book ${b.n}`, path: idiomsBookPath(b.n) },
      { name: x.name, path: idiomPath(b.n, idiomSlug(x.anchor)) },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "DefinedTerm",
      "@id": `${url}#term`,
      name: x.name,
      description: x.meaning,
      url,
      inLanguage: "en",
      inDefinedTermSet: {
        "@type": "DefinedTermSet",
        name: idiomsBookHeading(b),
        url: absoluteUrl(idiomsBookPath(b.n)),
      },
    },
  ];
}
