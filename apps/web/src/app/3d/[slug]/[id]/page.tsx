import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { model3dById } from "@/lib/ar/models3d";
import TurntableViewer from "@/components/ar/TurntableViewer";

export const dynamic = "force-dynamic";

/** Trang riêng của một nhân vật 3D xem 360° (không cần đăng nhập, không cần camera): `/3d/<khoá>/<mã>`, dùng làm link gửi tay hoặc mã QR. */
export function generateMetadata({ params }: { params: { slug: string; id: string } }): Metadata {
  const m = model3dById(params.slug, params.id);
  return { title: m ? `${m.term} · 360°` : "360°", robots: { index: false, follow: false } };
}

export default async function Model3dPage({ params }: { params: { slug: string; id: string } }) {
  const m = model3dById(params.slug, params.id);
  if (!m) notFound();
  const t = await getT();
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 lg:px-6">
      <h1 className="text-h1">{m.term}</h1>
      <p className="text-meta text-muted mt-2">{m.meaning}</p>
      <div className="mt-4">
        <TurntableViewer base={`${base}${m.base}`} frames={m.frames} ext={m.ext} label={`${t("practice.ar.view3d.label")}: ${m.term}`} hint={t("practice.ar.view3d.hint")} />
      </div>
      <p className="mt-6 text-center">
        <Link href={`/learn/${params.slug}/ar`} className="link">{t("practice.ar.title")} →</Link>
      </p>
    </main>
  );
}
