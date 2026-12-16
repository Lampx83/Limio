import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { channelName, channelsOf, parseShorts, SHORTS_LIST_KEY, startIndex, type Short } from "@/lib/shorts";
import { resolveKey } from "@/lib/storage-serve";
import { ShortsFeed } from "./ShortsFeed";

const loadShorts = cache(async (): Promise<Short[]> => {
  const file = await resolveKey(SHORTS_LIST_KEY);
  if (!file) return [];
  try {
    return parseShorts(JSON.parse((await file.get()).toString("utf8")));
  } catch {
    return [];
  }
});

const pick = (list: Short[], channel: string | undefined) => (channel ? list.filter((s) => s.channel === channel) : list);

export async function shortsMetadata(channel: string | undefined, v: string | undefined): Promise<Metadata> {
  const list = pick(await loadShorts(), channel);
  const shared = list[startIndex(list, v)];
  const feed = channel ? `${channelName(channel)} · Shorts` : "Shorts";
  if (!shared) return { title: feed };
  const title = v ? `${shared.title} · Shorts` : feed;
  const description = "English idioms in short videos. Watch, guess the meaning, swipe for the next one.";
  return {
    title,
    description,
    openGraph: { title, description, images: [`/shorts/media/${shared.poster}`] },
    // đang thử nghiệm, chưa cho công cụ tìm kiếm lập chỉ mục
    robots: { index: false, follow: false },
  };
}

/** Trang lướt video: tất cả, hoặc riêng một kênh. */
export async function ShortsView({ channel, v }: { channel?: string; v?: string }) {
  const all = await loadShorts();
  const list = pick(all, channel);
  if (!list.length) notFound();
  return <ShortsFeed key={channel ?? ""} items={list} start={startIndex(list, v)} channels={channelsOf(all)} channel={channel} />;
}
