import { notFound } from "next/navigation";
import { getSpaceBySlug } from "@/lib/space/resolve";
import { renderSpaceOg } from "@/lib/space/og";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const cfg = await getSpaceBySlug(params.slug);
  if (!cfg) notFound();
  return renderSpaceOg(cfg);
}
