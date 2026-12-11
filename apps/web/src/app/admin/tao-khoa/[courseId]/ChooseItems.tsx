import { ITEMS } from "@/lib/courseItems";
import { Tick } from "../../tien-do-hoc-lieu/Tick";

/** Bước 3: tích những món khoá này cần. Cùng các ô với bảng chọn việc ở trang Học liệu. */
export function ChooseItems({ slug, ticked }: { slug: string; ticked: string[] }) {
  // Món chỉ có ở vài môn (luyện viết chữ theo nét) không bày ra cho khoá mới.
  const items = ITEMS.filter((i) => !i.special);
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {groups.map((group) => (
        <fieldset key={group} className="card">
          <legend className="sr-only">{group}</legend>
          <p className="mb-2 font-semibold" aria-hidden>{group}</p>
          <ul>
            {items
              .filter((i) => i.group === group)
              .map((item) => (
                <li key={item.key}>
                  <Tick course={slug} item={item.key} label={item.label} text={item.label} checked={ticked.includes(item.key)} />
                </li>
              ))}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
