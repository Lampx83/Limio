import type { LessonRow } from "@/lib/courseMaterials";
import { loadTree } from "./cay/loadTree";
import { TreeView } from "./cay/TreeView";

/**
 * Cách máy tạo sách chia một giáo trình: Collection → Book → Lesson → đơn vị (sổ cái trong database, docs/van-hanh/may-tao-sach.md).
 * Chỉ đọc. Chỉ Book đang chọn được liệt kê đầy đủ; Book khác thu gọn một dòng vì sách lớn (HSK) có hàng nghìn đơn vị.
 */
export async function LedgerSection({ seriesKey, openBook, rows }: { seriesKey: string; openBook?: string; rows: LessonRow[] }) {
  const tree = await loadTree(seriesKey, rows);
  return (
    <section className="space-y-3" aria-labelledby="so-cai">
      <div>
        <h2 id="so-cai" className="text-h2">
          Sách được chia thế nào
        </h2>
        <p className="text-caption">Mỗi đơn vị (một thành ngữ, một từ, một điểm ngữ pháp) thuộc một bài, bài thuộc Book, Book thuộc Collection. Bấm tên Book để mở.</p>
      </div>
      {tree ? (
        <TreeView
          data={tree}
          openBook={openBook ?? [...tree.collections.flatMap((c) => c.books), ...tree.looseBooks][0]?.code}
          bookHref={(code) => `?khoa=${seriesKey}&sb=${code}#so-cai`}
        />
      ) : (
        <div className="banner-info">Giáo trình này chưa có trong sổ cái của máy tạo sách (chưa nhập đơn vị, bài, Book).</div>
      )}
    </section>
  );
}
