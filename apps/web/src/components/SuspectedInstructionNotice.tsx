import { TriangleAlert } from "lucide-react";

/** Báo giảng viên: bài làm có câu nhắn người chấm. Chỉ để xem lại — không trừ điểm, và bài không nằm trong chốt hàng loạt. */
export default function SuspectedInstructionNotice({ quote }: { quote: string }) {
  return (
    <div className="banner-warning text-xs">
      <p className="font-medium">
        <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-text-bottom" aria-hidden />
        Bài này có câu giống lời nhắn cho người chấm
      </p>
      <p className="mt-1 break-words">&ldquo;{quote}&rdquo;</p>
      <p className="mt-1">
        Bài không bị trừ điểm vì câu này và không nằm trong phần chốt hàng loạt. Điểm AI gợi ý chỉ để tham khảo, bạn hãy tự đọc bài rồi chấm.
      </p>
    </div>
  );
}
