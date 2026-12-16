import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { prisma } from "@feedbackme/db";
import { redoJobAction } from "../actions";

type Job = { id: string; item: string; status: string };

function Redo({ courseId, job, what }: { courseId: string; job: Job | undefined; what: string }) {
  if (!job || job.status === "running") return null;
  return (
    <form action={redoJobAction.bind(null, courseId, job.id)} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <label className="flex-1 text-sm">
        Chưa ưng {what}? Ghi chỗ cần sửa
        <textarea name="note" rows={2} required maxLength={2000} className="input mt-1 w-full" />
      </label>
      <button type="submit" className="btn btn-secondary">Làm lại {what}</button>
    </form>
  );
}

/** Bước 4: bài mẫu đúng như máy vừa làm, mỗi phần có ô góp ý riêng. */
export async function Sample({ courseId, lessonId, jobs }: { courseId: string; lessonId: string; jobs: Job[] }) {
  const [content, quiz, narration] = await Promise.all([
    prisma.contentItem.findFirst({ where: { lessonId, type: "markdown" }, orderBy: { createdAt: "asc" } }),
    prisma.quiz.findFirst({
      where: { lessonId, isHidden: false },
      orderBy: { createdAt: "desc" },
      include: { questions: { orderBy: { orderIndex: "asc" }, include: { options: { orderBy: { orderIndex: "asc" } } } } },
    }),
    prisma.lessonNarration.findUnique({ where: { lessonId_kind: { lessonId, kind: "lecture" } } }),
  ]);
  const job = (item: string) => jobs.find((j) => j.item === item && j.status !== "queued") ?? jobs.find((j) => j.item === item);
  const body = String((content?.payload as { body?: unknown } | undefined)?.body ?? "");
  const hasPicture = body.startsWith("![");
  if (!body) return <p className="text-sm text-muted">Bài mẫu chưa có gì. Máy làm xong phần nào thì phần đó hiện ở đây.</p>;
  return (
    <div className="space-y-4">
      <div className="card prose prose-sm max-w-none dark:prose-invert">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
      </div>
      <Redo courseId={courseId} job={job("web")} what="bài đọc" />
      {hasPicture && <Redo courseId={courseId} job={job("pictures")} what="tranh" />}
      {narration?.audioKey && (
        <>
          <audio controls preload="none" className="w-full" src={`/api/lessons/${lessonId}/narration/lecture?v=${narration.updatedAt.getTime()}`} />
          <Redo courseId={courseId} job={job("audio")} what="giọng đọc" />
        </>
      )}
      {quiz && quiz.questions.length > 0 && (
        <>
          <ol className="card list-decimal space-y-3 pl-8">
            {quiz.questions.map((q) => (
              <li key={q.id}>
                <p className="font-medium">{q.prompt}</p>
                <ul>
                  {q.options.map((o) => (
                    <li key={o.id} className={o.isCorrect ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-muted"}>
                      {o.isCorrect ? "✓ " : "• "}
                      {o.label}
                    </li>
                  ))}
                </ul>
                {q.explanation && <p className="text-sm text-muted">{q.explanation}</p>}
              </li>
            ))}
          </ol>
          <Redo courseId={courseId} job={job("exercises")} what="bài tập" />
        </>
      )}
    </div>
  );
}
