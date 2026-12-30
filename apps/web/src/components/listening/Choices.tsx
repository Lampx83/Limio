"use client";

/** Nhóm lựa chọn của phiếu Pre/Post. Mỗi lựa chọn là một dòng bấm được cả chiều ngang, đủ lớn cho ngón tay. */
export function Choices<T extends string | number>({
  name,
  options,
  value,
  onChange,
  type = "checkbox",
  max,
  columns = true,
}: {
  name: string;
  options: Array<readonly [T, string]>;
  value: readonly T[];
  onChange: (next: T[]) => void;
  type?: "checkbox" | "radio";
  max?: number;
  columns?: boolean;
}) {
  return (
    <div className={`grid gap-x-6 ${columns ? "sm:grid-cols-2" : ""}`}>
      {options.map(([key, label]) => {
        const on = value.includes(key);
        const full = !on && max !== undefined && value.length >= max;
        return (
          <label key={key} className={`flex min-h-11 items-start gap-3 rounded-lg px-2 py-2.5 text-body ${full ? "opacity-50" : "cursor-pointer hover:bg-[rgb(var(--surface-muted))]"}`}>
            <input
              type={type}
              name={name}
              checked={on}
              disabled={full}
              onChange={() => onChange(type === "radio" ? [key] : on ? value.filter((v) => v !== key) : [...value, key])}
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
            />
            <span>{label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function Question({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-token pt-5">
      <legend className="float-left mb-2 w-full text-body font-semibold">
        {title}
        {hint && <span className="ml-1 font-normal text-muted">{hint}</span>}
      </legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

export const entries = <K extends string>(o: Record<K, string>) => Object.entries(o) as Array<[K, string]>;
