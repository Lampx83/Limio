/** Quyết định nhập và đổi đề cương 6 cụm, tách khỏi cơ sở dữ liệu. Hàm thuần. */
export type Question = { key: string; type: string; [k: string]: unknown };
/** Một khối của bài: chuỗi là richtext; thẻ từ là khối bảng từ (flashcard). */
export type Content = string | { type: "vocab_list"; payload: unknown };
export type LessonWant = {
  title: string;
  description: string;
  durationMin: number;
  contents: Content[];
  quiz: { title: string; passThresholdPct: number; requireConfidence: boolean; questions: Question[] };
};
export type Manifest = {
  course: { description: string };
  modules: { title: string; lessons: LessonWant[] }[];
  intro: { lessonId: string; contentItemId: string; from: string; html: string; description: string };
};
/** Tệp trạng thái: mã chặng theo chỉ số, mã bài theo «chỉ số chặng/chỉ số bài», và những gì lần đổi đã đụng. */
export type State = {
  modules: Record<string, string>;
  lessons: Record<string, string>;
  swap?: { hidden: string[]; introModuleId: string; introOrderIndex: number; courseDescription: string; introDescription: string | null };
};
export type Have = { contentCount: number; hasQuiz: boolean; keys: string[] };

export function contentInput(content: Content, orderIndex: number) {
  return typeof content === "string" ? { type: "richtext" as const, orderIndex, payload: { html: content } } : { type: content.type, orderIndex, payload: content.payload };
}

export function lessonTodo(want: LessonWant, have: Have): { contentFrom: number; quiz: boolean; questions: number[] } {
  if (have.contentCount > want.contents.length) throw new Error(`«${want.title}» đang có ${have.contentCount} khối, đề cương chỉ có ${want.contents.length}`);
  const wanted = want.quiz.questions.map((q) => q.key);
  const strange = have.keys.filter((k) => !wanted.includes(k));
  if (strange.length) throw new Error(`«${want.title}» có câu hỏi lạ: ${strange.join(", ")}`);
  return { contentFrom: have.contentCount, quiz: !have.hasQuiz, questions: wanted.flatMap((k, i) => (have.keys.includes(k) ? [] : [i])) };
}

export function importProblem(state: State, courseKeys: string[], manifest: Manifest): string | null {
  const first = manifest.modules[0]!.lessons[0]!.quiz.questions[0]!.key;
  if (Object.keys(state.lessons).length || !courseKeys.includes(first)) return null;
  return `khoá đã có câu hỏi «${first}» mà tệp trạng thái trống: tìm lại tệp trạng thái của lần nhập trước, đừng nhập thêm`;
}

export function swapProblems(manifest: Manifest, state: State, have: (lessonId: string) => Have | undefined): string[] {
  return manifest.modules.flatMap((m, mi) =>
    m.lessons.flatMap((l, li) => {
      const id = state.lessons[`${mi}/${li}`];
      const now = id ? have(id) : undefined;
      if (!state.modules[mi] || !now) return [`«${l.title}» chưa nhập`];
      const todo = lessonTodo(l, now);
      return todo.contentFrom < l.contents.length || todo.quiz || todo.questions.length ? [`«${l.title}» nhập chưa đủ`] : [];
    }),
  );
}

export function swapModules(all: { id: string; isHidden: boolean }[], newIds: string[]): { hide: string[]; show: string[] } {
  return {
    hide: all.filter((m) => !m.isHidden && !newIds.includes(m.id)).map((m) => m.id),
    show: all.filter((m) => m.isHidden && newIds.includes(m.id)).map((m) => m.id),
  };
}
