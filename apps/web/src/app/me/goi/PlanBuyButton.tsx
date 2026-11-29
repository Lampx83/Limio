"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/apiUrl";
import { submitCheckoutForm } from "@/lib/submitCheckoutForm";
import { CHECKOUT_ERROR_FALLBACK, CHECKOUT_ERROR_TEXT } from "@/lib/planPage";

/** Nút mua / gia hạn gói qua SePay; gói chỉ được cấp ở IPN (docs/tieu-chi/goi-tai-khoan.md). */
export default function PlanBuyButton({
  planPriceId,
  label,
  priceText,
}: {
  planPriceId: string;
  label: string;
  priceText: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl("/api/orders/checkout"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planPriceId, provider: "sepay_pg" }),
      });
      if (res.status === 401) {
        window.location.href = `/signin?callbackUrl=/me/goi`;
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        checkout?: { url: string; fields: Array<[string, string]> };
        error?: string;
      } | null;
      if (res.ok && data?.checkout) {
        submitCheckoutForm(data.checkout.url, data.checkout.fields);
        return;
      }
      setError(CHECKOUT_ERROR_TEXT[data?.error ?? ""] ?? CHECKOUT_ERROR_FALLBACK);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void buy()}
        disabled={busy}
        className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Đang chuyển tới SePay…" : `${label} · ${priceText}`}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
