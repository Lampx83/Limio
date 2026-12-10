import { redirect } from "next/navigation";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getRedis } from "@/lib/redis";
import { prisma } from "@feedbackme/db";
import { IDIOM_COLUMNS, idiomCells, idiomKey, splitSections, type VocabEntry } from "@/lib/idiomContentCheck";
import AdminSectionTabs from "../_components/AdminSectionTabs";
import { buildBooks, PARTS, ranges, statsFor, type Book, type Group, type PartCount, type Project, type StageState, type Worker } from "@/lib/contentProgress";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tiến độ học liệu" };

/**
 * Mỗi môn/khoá đang được sinh học liệu là một "dự án", tự đẩy bảng tiến độ của mình lên Redis
 * (khoá `ops:content-progress:<mã dự án>`, giá trị JSON kiểu `Project` ở `@/lib/contentProgress`) bằng script vận hành.
 * Trang gom dự án thành từng Book (họ English Idioms, Vietnamese Idioms, HSK): bảng tổng quan ở đầu, bấm một Book để xem chi tiết.
 * Xem docs/van-hanh/tien-do-hoc-lieu.md.
 */
const KEY_PREFIX = "ops:content-progress:";

const STATE_LABEL: Record<StageState, string> = { done: "Xong", partial: "Đang làm", todo: "Chưa làm", na: "Không áp dụng" };
const STATE_CLS: Record<StageState, string> = {
  done: "bg-emerald-500",
  partial: "bg-amber-400",
  todo: "bg-[rgb(var(--surface-muted))] border border-token",
  na: "border border-dashed border-token opacity-60",
};

function Dot({ s, title, size = "h-3 w-3" }: { s: StageState; title?: string; size?: string }) {
  return <span title={title ? `${STATE_LABEL[s]}: ${title}` : STATE_LABEL[s]} className={`inline-block rounded-full align-middle ${size} ${STATE_CLS[s]}`} />;
}

function timeAgo(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  if (m < 60 * 24) return `${Math.round(m / 60)} giờ trước`;
  return `${Math.round(m / 1440)} ngày trước`;
}

/** Tỉ lệ ô "xong" trên các ô áp dụng của một bảng. */
function groupProgress(g: Group) {
  let done = 0;
  let partial = 0;
  let total = 0;
  for (const r of g.rows)
    for (const c of g.columns) {
      const st = r.cells[c.key]?.state ?? "todo";
      if (st === "na") continue;
      total++;
      if (st === "done") done++;
      else if (st === "partial") partial++;
    }
  return { done, partial, total, pct: total ? Math.round((100 * done) / total) : 0 };
}

function ProgressBar({ done, partial, total }: { done: number; partial: number; total: number }) {
  if (!total) return null;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]" role="img" aria-label={`${done} xong, ${partial} đang làm, trên ${total}`}>
      <div className="bg-emerald-500" style={{ width: `${(100 * done) / total}%` }} />
      <div className="bg-amber-400" style={{ width: `${(100 * partial) / total}%` }} />
    </div>
  );
}

/** Bản đồ nhiệt: hàng = công đoạn, cột = từng Chủ đề; mỗi ô là một chấm có chú thích khi rê chuột. */
function Heatmap({ g }: { g: Group }) {
  // «12 · …» → 12; «601a · …» → 601a (mã phim English Idioms: bài 601, phim a)
  const num = (label: string) => label.match(/^\d+[a-z]?(?![a-z])/i)?.[0] ?? label.slice(0, 3);
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]" style={{ display: "grid", gridTemplateColumns: `7.5rem repeat(${g.rows.length}, minmax(0, 1fr)) 3rem`, rowGap: "0.35rem", alignItems: "center" }}>
        <div />
        {g.rows.map((r) => {
          const href = r.links?.[0]?.href;
          const review = (r.sub ?? "").includes("bài ôn");
          const t = `${r.label}${r.sub ? " · " + r.sub : ""}`;
          return (
            <div key={r.label} className={`text-center text-[11px] tabular-nums ${review ? "font-semibold text-muted" : "text-muted"}`} title={t}>
              {href ? (
                <a href={href} target="_blank" rel="noopener" className="link">
                  {num(r.label)}
                </a>
              ) : (
                num(r.label)
              )}
            </div>
          );
        })}
        <div />
        {g.columns.map((c) => {
          const n = g.rows.filter((r) => r.cells[c.key]?.state === "done").length;
          const app = g.rows.filter((r) => (r.cells[c.key]?.state ?? "todo") !== "na").length;
          return (
            <div key={c.key} className="contents">
              <div className="pr-2 text-xs leading-tight">{c.label}</div>
              {g.rows.map((r) => {
                const cell = r.cells[c.key];
                return (
                  <div key={r.label} className="flex justify-center">
                    {cell?.href ? (
                      <a href={cell.href} target="_blank" rel="noopener" className="rounded-full transition-transform hover:scale-125" aria-label={`${r.label} · ${c.label}`}>
                        <Dot s={cell.state} size="h-4 w-4" title={`${r.label} · ${c.label}${cell.detail ? " — " + cell.detail : ""}`} />
                      </a>
                    ) : (
                      <Dot s={cell?.state ?? "todo"} size="h-4 w-4" title={`${r.label} · ${c.label}${cell?.detail ? " — " + cell.detail : ""}`} />
                    )}
                  </div>
                );
              })}
              <div className="text-right text-[11px] tabular-nums text-muted">
                {n}/{app}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SmallTable({ g }: { g: Group }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-left text-caption">
          <tr className="border-b border-token">
            <th className="py-1.5 pr-2">&nbsp;</th>
            {g.columns.map((c) => (
              <th key={c.key} className="px-1.5 py-1.5 text-center font-normal">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {g.rows.map((r) => (
            <tr key={r.label} className="border-b border-token">
              <td className="py-1.5 pr-2 font-medium">
                {r.links?.[0]?.href ? (
                  <a href={r.links[0].href} className="link" target="_blank" rel="noopener">
                    {r.label}
                  </a>
                ) : (
                  r.label
                )}
              </td>
              {g.columns.map((c) => (
                <td key={c.key} className="px-1.5 py-1.5 text-center">
                  <Dot s={r.cells[c.key]?.state ?? "todo"} title={r.cells[c.key]?.detail} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function loadProjects(): Promise<Project[]> {
  try {
    const redis = getRedis();
    const keys: string[] = [];
    let cursor = "0";
    do {
      const [next, batch] = await redis.scan(cursor, "MATCH", `${KEY_PREFIX}*`, "COUNT", 100);
      cursor = next;
      keys.push(...batch);
    } while (cursor !== "0" && keys.length < 200);
    const out: Project[] = [];
    for (const k of keys.sort()) {
      const raw = await redis.get(k);
      if (!raw) continue;
      try {
        out.push(JSON.parse(raw) as Project);
      } catch {
        /* bỏ qua bản ghi hỏng */
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Chữ (LLM), audio, tranh của từng thành ngữ English Idioms, đọc thẳng bài trên web (thầy dặn 08/12/2026: bảng phải có hết,
 * không chỉ ảnh và clip của 232). Gắn thêm ba hàng vào đầu bảng «từng phim»; lỗi DB thì để nguyên bảng.
 */
async function withIdiomContent(group: Group): Promise<Group> {
  try {
    const items = await prisma.contentItem.findMany({
      where: { isHidden: false, type: { in: ["vocab_list", "richtext"] }, lesson: { module: { course: { slug: "english-idioms" } } } },
      select: { type: true, payload: true },
    });
    const vocab = new Map<string, VocabEntry>();
    const sections = new Map<string, string>();
    for (const it of items) {
      const payload = (it.payload ?? {}) as { items?: VocabEntry[]; html?: string };
      if (it.type === "vocab_list") for (const v of payload.items ?? []) if (v.term) vocab.set(idiomKey(v.term), v);
      if (it.type === "richtext" && payload.html?.includes("<h3")) for (const [k, v] of splitSections(payload.html)) if (!sections.has(k)) sections.set(k, v);
    }
    return {
      ...group,
      columns: [...IDIOM_COLUMNS, ...group.columns],
      rows: group.rows.map((r) => {
        const key = idiomKey(r.label.replace(/^[^·]*·\s*/, ""));
        return { ...r, cells: { ...idiomCells(vocab.get(key), sections.get(key)), ...r.cells } };
      }),
    };
  } catch {
    return group;
  }
}

/** Ô «có/thiếu» của một phần trong bảng tổng quan: xong/tổng, màu theo mức đủ. */
function PartCell({ c, part }: { c?: PartCount; part: string }) {
  if (!c || c.total === 0)
    return (
      <span className="text-muted" title={`${part}: luồng này chưa theo dõi`}>
        —
      </span>
    );
  const full = c.done === c.total;
  const none = c.done === 0 && c.partial === 0;
  const cls = full ? "text-emerald-700 dark:text-emerald-300" : none ? "text-red-700 dark:text-red-300" : "text-amber-800 dark:text-amber-300";
  const title = `${part}: ${c.done}/${c.total} xong${c.partial ? `, ${c.partial} đang làm` : ""}${full ? "" : `, thiếu ${c.total - c.done}`}`;
  return (
    <span className={`tabular-nums ${cls}`} title={title}>
      {full ? "✓ " : ""}
      {c.done}/{c.total}
    </span>
  );
}

function Overview({ families, selected }: { families: ReturnType<typeof buildBooks>["families"]; selected?: string }) {
  return (
    <section className="space-y-3" aria-labelledby="tong-quan">
      <h2 id="tong-quan" className="text-h2">
        Tổng quan các Book
      </h2>
      <p className="text-caption">
        Mỗi ô là số việc đã xong trên tổng số việc của phần đó (<span className="text-emerald-700 dark:text-emerald-300">đủ</span>,{" "}
        <span className="text-amber-800 dark:text-amber-300">đang thiếu</span>, <span className="text-red-700 dark:text-red-300">chưa có gì</span>, — là luồng chưa theo dõi
        phần này). Bấm tên Book để xem chi tiết.
      </p>
      <div className="overflow-x-auto rounded-lg border border-token">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-caption">
            <tr className="border-b border-token">
              <th className="px-3 py-2 font-normal">Book</th>
              <th className="w-40 px-2 py-2 font-normal">Hoàn thành</th>
              {PARTS.map((p) => (
                <th key={p.key} className="px-2 py-2 text-center font-normal">
                  {p.label}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-normal">Cập nhật</th>
            </tr>
          </thead>
          {families.map(({ family, books, notStarted }) => (
            <tbody key={family.id}>
              <tr className="border-b border-token bg-[rgb(var(--surface-muted))]">
                <th colSpan={PARTS.length + 3} className="px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-wide">
                  {family.title}
                  <span className="ml-2 font-normal normal-case tracking-normal text-muted">
                    {books.length}
                    {family.total ? `/${family.total}` : ""} Book đã bắt đầu
                  </span>
                </th>
              </tr>
              {books.map((b) => {
                const on = b.key === selected;
                return (
                  <tr key={b.key} className={`border-b border-token ${on ? "bg-amber-50 dark:bg-amber-950/40" : ""}`}>
                    <td className="px-3 py-2 font-medium">
                      <a href={`?book=${b.key}#chi-tiet`} className="link" aria-current={on ? "true" : undefined}>
                        {b.label}
                      </a>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <ProgressBar done={b.pct} partial={0} total={100} />
                        </div>
                        <span className="w-9 text-right text-xs tabular-nums">{b.pct}%</span>
                      </div>
                    </td>
                    {PARTS.map((p) => (
                      <td key={p.key} className="px-2 py-2 text-center text-xs">
                        <PartCell c={b.parts[p.key]} part={p.label} />
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-2 py-2 text-right text-xs text-muted">{timeAgo(b.project.updatedAt)}</td>
                  </tr>
                );
              })}
              {notStarted.length > 0 && (
                <tr className="border-b border-token text-muted">
                  <td className="px-3 py-2">
                    {family.bookLabel(notStarted[0]!).replace(/\d+$/, "")}
                    {ranges(notStarted)}
                  </td>
                  <td colSpan={PARTS.length + 2} className="px-2 py-2 text-xs">
                    chưa bắt đầu ({notStarted.length} Book)
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

const WORKER_STATE: Record<Worker["state"], { label: string; dot: string }> = {
  busy: { label: "Đang làm", dot: "bg-emerald-500" },
  on: { label: "Đang bật", dot: "bg-sky-500" },
  idle: { label: "Rảnh", dot: "bg-amber-400" },
  done: { label: "Xong việc", dot: "bg-[rgb(var(--surface-muted))] border border-token" },
  off: { label: "Đang tắt", dot: "bg-red-500" },
};

/** Worker nào đang chạy (thầy hỏi 10/12/2026). Danh sách do máy chủ gửi lên cùng bảng tiến độ, khoảng 10–20 phút một lần. */
function WorkerBoard({ project }: { project: Project }) {
  const workers = project.workers ?? [];
  const busy = workers.filter((w) => w.state === "busy").length;
  const off = workers.filter((w) => w.state === "off").length;
  const stale = Date.now() - new Date(project.updatedAt).getTime() > 90 * 60000;
  return (
    <details className="rounded-lg border border-token p-3" open>
      <summary className="cursor-pointer text-sm font-semibold">
        Worker đang chạy: {project.title.replace(/ · .*$/, "")}
        <span className="ml-2 font-normal text-muted">
          {busy} đang làm{off ? `, ${off} đang tắt` : ""} · cập nhật {timeAgo(project.updatedAt)}
        </span>
      </summary>
      {stale && <p className="banner-warning mt-2">Hơn 90 phút chưa có tin mới, bảng này có thể đã cũ.</p>}
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="text-left text-caption">
            <tr className="border-b border-token">
              <th className="py-1.5 pr-3 font-normal">Tình trạng</th>
              <th className="py-1.5 pr-3 font-normal">Việc</th>
              <th className="py-1.5 pr-3 font-normal">Worker, máy và tệp chạy</th>
              <th className="py-1.5 font-normal">Dòng nhật ký gần nhất</th>
            </tr>
          </thead>
          <tbody>
            {workers.map((w) => (
              <tr key={`${w.host}-${w.name}`} className="border-b border-token align-top">
                <td className="whitespace-nowrap py-1.5 pr-3">
                  <span className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle ${WORKER_STATE[w.state]?.dot ?? ""}`} />
                  {WORKER_STATE[w.state]?.label ?? w.state}
                </td>
                <td className="py-1.5 pr-3 font-medium">{w.job}</td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-muted">
                  <code>{w.name}</code> · máy {w.host} · <code>{w.file}</code>
                </td>
                <td className="py-1.5 text-muted">
                  {w.at ? `${timeAgo(w.at)}: ` : ""}
                  {w.last}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Chi tiết một Book (hoặc một dự án chưa xếp vào họ khoá nào). */
function Detail({ heading, project, groups, progress, stats, pct }: { heading: string; project: Project; groups: Group[]; progress: Book["progress"]; stats: NonNullable<Project["stats"]>; pct?: number }) {
  const p = project;
  const matrices = groups.filter((g) => g.rows.length >= 8);
  const tables = groups.filter((g) => g.rows.length < 8);
  return (
    <section id="chi-tiet" className="scroll-mt-4 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-token pb-2">
        <h2 className="text-h2">
          {heading}
          {pct != null && <span className="ml-2 text-base font-normal text-muted">{pct}% hoàn thành</span>}
        </h2>
        <p className="text-caption">
          Cập nhật {timeAgo(p.updatedAt)}
          {p.link && (
            <>
              {" · "}
              <a href={p.link.href} className="link" target="_blank" rel="noopener">
                {p.link.label}
              </a>
            </>
          )}
        </p>
      </div>
      {p.subtitle && <p className="text-caption">{p.subtitle}</p>}

      {stats.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg border border-token px-3 py-2" title={s.hint}>
              <div className="truncate text-caption">{s.label}</div>
              <div className="text-lg font-semibold leading-tight">{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {progress.length > 0 && (
        <ul className="divide-y divide-[rgb(var(--border))] rounded-lg border border-token text-sm">
          {progress.map((it) => (
            <li key={it.label} className="px-3 py-2">
              <div className="flex items-center gap-3">
                <span className="flex-1 font-medium">{it.label}</span>
                <span className="text-xs tabular-nums text-muted">
                  {it.done}/{it.total}
                </span>
              </div>
              <div className="mt-1">
                <ProgressBar done={Math.min(it.done, it.total)} partial={0} total={it.total} />
              </div>
              {it.note && <p className="mt-1 text-caption">{it.note}</p>}
            </li>
          ))}
        </ul>
      )}

      {matrices.map((g) => {
        const pr = groupProgress(g);
        return (
          <div key={g.id} className="rounded-lg border border-token p-3">
            <div className="mb-2 flex items-center gap-3">
              <h3 className="text-sm font-semibold">{g.title.replace(": từng Chủ đề", "")}</h3>
              <div className="flex-1">
                <ProgressBar {...pr} />
              </div>
              <span className="text-xs tabular-nums text-muted">{pr.pct}%</span>
            </div>
            {g.note && <p className="mb-2 text-caption">{g.note}</p>}
            <Heatmap g={g} />
          </div>
        );
      })}

      {tables.map((g) => (
        <details key={g.id} className="rounded-lg border border-token p-3" open={!g.collapsed}>
          <summary className="cursor-pointer text-sm font-semibold">{g.title}</summary>
          <div className="mt-2">
            <SmallTable g={g} />
          </div>
        </details>
      ))}

      {/* Ghi chú và Nhật ký giờ qua giờ không hiển thị (thầy 07/12/2026): trang chỉ để xem có gì, thiếu gì. */}
      {p.forecast && (
        <details className="rounded-lg border border-token px-3 py-2 text-sm sm:max-w-sm">
          <summary className="cursor-pointer font-medium">Dự báo</summary>
          <div className="mt-2 whitespace-pre-line text-caption">{p.forecast.text}</div>
          {p.forecast.assumptions && (
            <ul className="mt-1 list-disc pl-4 text-caption">
              {p.forecast.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </details>
      )}
    </section>
  );
}

export default async function AdminContentProgressPage({ searchParams }: { searchParams: { book?: string } }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/tien-do-hoc-lieu");
  if (!(await isAdmin(userId))) redirect("/");

  // Bảng «từng phim» của English Idioms thêm ba hàng chữ/audio/ảnh đọc từ bài trên web, trước khi gom Book để bảng tổng quan cũng đếm.
  const projects = await Promise.all(
    (await loadProjects()).map(async (p) =>
      p.id === "english-idioms" && p.groups ? { ...p, groups: await Promise.all(p.groups.map((g) => (g.id === "phim" ? withIdiomContent(g) : g))) } : p,
    ),
  );
  const { families, others } = buildBooks(projects);
  const books = families.flatMap((f) => f.books);
  const other = others.find((p) => p.id === searchParams.book);
  const book = books.find((b) => b.key === searchParams.book) ?? (other ? undefined : books[0]);

  return (
    <main className="space-y-8">
      <AdminSectionTabs section="content" />
      <div>
        <h1 className="text-h1">Tiến độ học liệu</h1>
        <p className="text-caption">
          <Dot s="done" /> xong &nbsp; <Dot s="partial" /> đang làm &nbsp; <Dot s="todo" /> chưa làm &nbsp; <Dot s="na" /> không áp dụng. Rê chuột vào chấm hoặc số Chủ đề để xem chi tiết.
        </p>
      </div>

      {books.length === 0 && others.length === 0 && <div className="banner-info">Chưa có dự án nào đẩy tiến độ lên.</div>}

      {projects
        .filter((p) => p.workers?.length)
        .map((p) => (
          <WorkerBoard key={p.id} project={p} />
        ))}

      <Overview families={families} selected={book?.key} />

      {others.length > 0 && (
        <p className="text-caption">
          Môn khác:{" "}
          {others.map((p, i) => (
            <span key={p.id}>
              {i > 0 && " · "}
              <a href={`?book=${p.id}#chi-tiet`} className="link">
                {p.title}
              </a>
            </span>
          ))}
        </p>
      )}

      {book && (
        <Detail heading={`${book.family.title} · ${book.label}`} project={book.project} groups={book.groups} progress={book.progress} stats={statsFor(book)} pct={book.pct} />
      )}
      {other && <Detail heading={other.title} project={other} groups={other.groups ?? []} progress={other.progress ?? []} stats={other.stats ?? []} />}
    </main>
  );
}
