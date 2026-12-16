import type { LessonRow, StepView } from "./courseMaterials";
import type { Profile } from "./courseProfiles";

/**
 * Các món một giáo trình có thể có, mỗi món là một dòng ở phần «Biên soạn» của trang chi tiết khoá (thầy Lâm 11/12/2026:
 * «có 1 trang hiện như này để tôi check vào là mỗi cuốn sẽ làm gì, nếu check thì mới làm»).
 * Không giả định giáo trình là ngoại ngữ: món nào không hợp thì giáo trình khai «không áp dụng».
 */
export type Have = "yes" | "part" | "no" | "na" | "unknown";
export interface Cell {
  have: Have;
  note?: string;
}

export interface ItemDef {
  key: string;
  label: string;
  group: string;
  /** đo theo một bước trong quy trình sản xuất */
  step?: string;
  /** đo bằng số bài có loại nội dung này; `dictionary`, `sentence` là tính năng tự bật khi khoá có bảng từ */
  count?: "dethi" | "phienam" | "nguongoc" | "dictionary" | "sentence";
  /** món phải có trước */
  needs?: string[];
  /** chỉ vài giáo trình mới có: giáo trình không khai thì là «không áp dụng» */
  special?: boolean;
  /**
   * Món này tốn gì của máy chủ, đọc từ mã (thầy Lâm 12/12/2026: nhiều khoá chạy song song, «đặc biệt là những gì làm bằng CPU»).
   * gpu = qua hàng đợi Vidgen, tranh nhau GPU 232; cpu = chạy ngay khi khoá được bật, không phải nhường GPU.
   * Không khai = chưa xác minh, không đoán.
   */
  resource?: "gpu" | "cpu";
}

const group = (name: string, items: Omit<ItemDef, "group">[]): ItemDef[] => items.map((i) => ({ ...i, group: name }));

export const ITEMS: ItemDef[] = [
  ...group("Nội dung", [
    { key: "web", label: "Bài học trên web", step: "web" },
    { key: "exercises", label: "Bài tập", step: "exercises", needs: ["web"] },
    { key: "exam", label: "Bài luyện dạng đề thi", count: "dethi", needs: ["web"] },
    { key: "flashcards", label: "Thẻ lật ôn từ", step: "idioms" },
    { key: "dictionary", label: "Từ điển trong khoá", count: "dictionary", needs: ["flashcards"] },
    { key: "ipa", label: "Phiên âm", count: "phienam", needs: ["web"] },
    { key: "origin", label: "Nguồn gốc, chuyện xưa có dẫn nguồn", count: "nguongoc", needs: ["web"] },
  ]),
  ...group("Hình, tiếng, phim", [
    { key: "audio", label: "Tiếng đọc", step: "audio", needs: ["web"] },
    { key: "pictures", resource: "gpu", label: "Tranh", step: "pictures", needs: ["web"] },
    { key: "portraits", resource: "gpu", label: "Nhân vật xuyên suốt", step: "portraits" },
    { key: "film", resource: "gpu", label: "Phim, video trên bài", step: "publish", needs: ["portraits"] },
    { key: "live", resource: "gpu", label: "Chân dung cử động", step: "live", needs: ["portraits"] },
    { key: "song", label: "Bài hát", step: "song", needs: ["web"] },
  ]),
  ...group("Luyện tập với máy", [
    { key: "sentence", label: "AI sửa câu tự đặt", count: "sentence", needs: ["flashcards"] },
    { key: "speaking", label: "Luyện nói với nhân vật", needs: ["portraits"] },
    { key: "dub", label: "Lồng tiếng theo phim", needs: ["film"] },
    { key: "writing", label: "Luyện viết chữ theo nét", needs: ["flashcards"], special: true },
    { key: "challenge", label: "Thử thách, bảng xếp hạng tuần và tháng", needs: ["exercises"] },
  ]),
  ...group("Sách và sản phẩm kèm", [
    { key: "flipbook", resource: "cpu", label: "Sách lật, PDF, mã QR", step: "flipbook", needs: ["pictures", "audio"] },
    { key: "cards", resource: "cpu", label: "Thẻ giấy có mã QR", step: "cards", needs: ["pictures"] },
    { key: "ar", label: "AR soi tranh", needs: ["pictures"] },
    { key: "models3d", label: "Nhân vật, nhà 3D", needs: ["portraits"] },
  ]),
  ...group("Marketing", [
    { key: "landing", label: "Trang giới thiệu khoá", step: "landing", needs: ["web"] },
    { key: "shorts", label: "Video ngắn TikTok, Reels, Shorts", step: "shorts", needs: ["film"] },
    { key: "introvideo", label: "Video giới thiệu khoá khoảng 1 phút", needs: ["web"] },
    { key: "poster", label: "Poster, banner, ảnh bìa, ảnh chia sẻ link", needs: ["pictures"] },
    { key: "social", label: "Bài đăng mạng xã hội (chữ và ảnh)", needs: ["pictures"] },
    { key: "flyer", label: "Tờ giới thiệu PDF", needs: ["pictures"] },
  ]),
];

/** Câu nhắc ghi cạnh tên nhóm. */
export const GROUP_NOTES: Record<string, string> = { Marketing: "Máy chỉ làm sẵn, việc đăng ra ngoài thầy tự làm." };

export interface ItemSource {
  profile: Profile;
  steps: StepView[];
  lessons: LessonRow[];
}

const share = (done: number, total: number, unit: string): Cell => ({
  have: total > 0 && done >= total ? "yes" : done > 0 ? "part" : "no",
  note: `${done}/${total}${unit ? ` ${unit}` : ""}`,
});

export function cellFor(item: ItemDef, { profile, steps, lessons }: ItemSource): Cell {
  const declared = profile.items?.[item.key];
  if (declared) return declared;
  if (item.step) {
    const s = steps.find((x) => x.key === item.step);
    if (!s) return { have: "na" };
    if (s.done == null || !s.total) return { have: "unknown" };
    return share(s.done, s.total, s.unit);
  }
  if (item.count === "dictionary" || item.count === "sentence") {
    const withWords = lessons.filter((l) => l.has.tu).length;
    return { have: withWords >= (item.count === "dictionary" ? 2 : 1) ? "yes" : "no" };
  }
  if (item.count) {
    const key = item.count;
    return share(lessons.filter((l) => l.has[key]).length, lessons.length, "bài");
  }
  return { have: item.special ? "na" : "no" };
}

export type Column = Map<string, Cell>;

export const itemColumns = (source: ItemSource): Column => new Map(ITEMS.map((i) => [i.key, cellFor(i, source)]));

/** Tên các món đứng trước còn chưa có gì, để ghi «đang chờ …» ở ô đã tích. */
export function waitingFor(item: ItemDef, column: Column): string[] {
  return (item.needs ?? []).filter((k) => column.get(k)?.have === "no").map((k) => ITEMS.find((i) => i.key === k)!.label);
}
