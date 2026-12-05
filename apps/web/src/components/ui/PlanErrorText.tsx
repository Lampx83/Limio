import Link from "next/link";
import { PLAN_UPGRADE_HINT } from "@/lib/planLimit";

/**
 * Hiện một chuỗi lỗi; nếu đó là thông báo hạn mức của gói cá nhân (kết thúc bằng PLAN_UPGRADE_HINT)
 * thì thay câu gợi ý cuối bằng nút "Nâng cấp gói". Chuỗi khác hiện nguyên văn.
 */
export default function PlanErrorText({ text }: { text: string }) {
  if (!text.endsWith(PLAN_UPGRADE_HINT)) return <>{text}</>;
  return (
    <>
      {text.slice(0, -PLAN_UPGRADE_HINT.length).trimEnd()}{" "}
      <Link href="/me/goi" className="font-medium underline">
        Nâng cấp gói
      </Link>
    </>
  );
}
