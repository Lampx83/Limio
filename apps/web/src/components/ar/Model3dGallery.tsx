"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { turntableOf, type Model3d } from "@/lib/ar/models3d";
import Model3dViewer from "./Model3dViewer";
import TurntableViewer from "./TurntableViewer";

/** Một hình 3D: mô hình thật nếu có, không thì vòng quay dựng sẵn. `prefix` là NEXT_PUBLIC_BASE_PATH. */
export function Model3dFigure({ item, prefix }: { item: Model3d; prefix: string }) {
  const t = useT();
  const spin = turntableOf(item, prefix);
  if (item.model) return <Model3dViewer key={item.id} model={item.model} poster={item.poster && `${prefix}${item.poster}`} term={item.term} fallback={spin} />;
  return spin ? <TurntableViewer key={item.id} {...spin} label={`${t("practice.ar.view3d.label")}: ${item.term}`} hint={t("practice.ar.view3d.hint")} /> : null;
}

/** Chọn và xem từng hình 3D của khoá. Mỗi lúc chỉ dựng một hình, để điện thoại không phải vẽ nhiều khung 3D cùng lúc. */
export default function Model3dGallery({ slug, items, prefix }: { slug: string; items: Model3d[]; prefix: string }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const item = items[at];
  if (!item) return null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {items.map((m, i) => (
          <button key={m.id} type="button" className={i === at ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"} aria-pressed={i === at} onClick={() => setAt(i)}>
            {m.term}
          </button>
        ))}
      </div>
      <figure className="mt-4">
        <Model3dFigure item={item} prefix={prefix} />
        <figcaption className="text-meta mt-3 text-center">
          <strong>{item.term}</strong>: {item.meaning}
          <Link href={`/3d/${slug}/${item.id}`} className="link ml-2 whitespace-nowrap">{t("practice.ar.view3d.own")}</Link>
        </figcaption>
      </figure>
    </>
  );
}
