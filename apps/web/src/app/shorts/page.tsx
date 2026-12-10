import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { parseShorts, SHORTS_LIST_KEY, startIndex, type Short } from "@/lib/shorts";
import { resolveKey } from "@/lib/storage-serve";
import { ShortsFeed } from "./ShortsFeed";

export const dynamic = "force-dynamic";

type Props = { searchParams: { v?: string } };

const loadShorts = cache(async (): Promise<Short[]> => {
  const file = await resolveKey(SHORTS_LIST_KEY);
  if (!file) return [];
  try {
    return parseShorts(JSON.parse((await file.get()).toString("utf8")));
  } catch {
    return [];
  }
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const list = await loadShorts();
  const shared = list[startIndex(list, searchParams.v)];
  if (!shared) return { title: "Shorts" };
  const title = `${shared.title} · Shorts`;
  const description = "English idioms in short videos. Watch, guess the meaning, swipe for the next one.";
  return {
    title,
    description,
    openGraph: { title, description, images: [`/shorts/media/${shared.poster}`] },
    // đang thử nghiệm, chưa cho công cụ tìm kiếm lập chỉ mục
    robots: { index: false, follow: false },
  };
}

export default async function ShortsPage({ searchParams }: Props) {
  const list = await loadShorts();
  if (!list.length) notFound();
  return <ShortsFeed items={list} start={startIndex(list, searchParams.v)} />;
}
