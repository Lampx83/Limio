import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SpaceHome, { spaceMetadata, type SpaceSearchParams } from "@/components/space/SpaceHome";
import { getSpaceBySlug } from "@/lib/space/resolve";

// Cần DB để biết khoá nào đã published, giống /catalog.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: SpaceSearchParams };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const cfg = await getSpaceBySlug(params.slug);
  if (!cfg) return { title: "Not found", robots: { index: false } };
  return spaceMetadata(cfg, searchParams);
}

export default async function SpacePage(props: Props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const cfg = await getSpaceBySlug(params.slug);
  if (!cfg) notFound();
  return <SpaceHome cfg={cfg} searchParams={searchParams} />;
}
