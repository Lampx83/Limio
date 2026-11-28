import Link from "next/link";
import type { PlanLimitDetails } from "@feedbackme/core-lms";
import { describePlanLimit } from "@/lib/planLimit";

/** Thông báo chạm hạn mức gói cho giảng viên. Server-safe, không state. */
export default function PlanLimitNotice({ details, className = "" }: { details: PlanLimitDetails; className?: string }) {
  return (
    <div className={`banner-warning flex flex-wrap items-center justify-between gap-3 ${className}`} role="status">
      <p className="text-body">{describePlanLimit(details)}</p>
      {details.source === "individual" && (
        <Link href="/me/goi" className="btn-secondary">
          Nâng cấp gói
        </Link>
      )}
    </div>
  );
}
