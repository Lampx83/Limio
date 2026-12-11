import { ITEMS, type ItemDef } from "@/lib/courseItems";
import { MACHINE_ITEMS } from "@/lib/courseFactory/queue";
import { Tick } from "../../tien-do-hoc-lieu/Tick";

/** Bước 3: tích những món khoá này cần. Cùng các ô với bảng chọn việc ở trang Học liệu. */
export function ChooseItems({ slug, ticked }: { slug: string; ticked: string[] }) {
  // Món chỉ có ở vài môn (luyện viết chữ theo nét) không bày ra cho khoá mới.
  const items: readonly ItemDef[] = ITEMS.filter((i) => !i.special);
  const list = (shown: readonly ItemDef[]) => (
    <ul className="flex flex-wrap gap-2">
      {shown.map((item) => (
        <li key={item.key}>
          <Tick course={slug} item={item.key} label={item.label} text={item.label} checked={ticked.includes(item.key)} />
        </li>
      ))}
    </ul>
  );
  const later = items.filter((i) => !MACHINE_ITEMS.includes(i.key));
  return (
    <div className="space-y-3">
      {list(items.filter((i) => MACHINE_ITEMS.includes(i.key)))}
      <details>
        <summary className="cursor-pointer text-sm text-muted">{later.length} món khác chưa có máy làm, tích để dành cho sau</summary>
        <div className="mt-2">{list(later)}</div>
      </details>
    </div>
  );
}
