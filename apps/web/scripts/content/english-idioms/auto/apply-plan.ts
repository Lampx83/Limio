/** Quyết định đăng một đơn vị (bài kèm quiz, tên module…) từ giá trị đang chạy. Hàm thuần. */
export type Change = { table: "course" | "module" | "lesson" | "contentItem" | "quiz" | "question" | "option" | "misconception"; id: string; field: string; from: string; to: string };
export type Decision = { action: "apply" | "done" | "stale"; todo: Change[] };

export function decide(changes: Change[], current: (c: Change) => string | null | undefined): Decision {
  const todo: Change[] = [];
  for (const c of changes) {
    const now = current(c);
    if (now === c.from) todo.push(c);
    // bất kỳ giá trị lạ nào (ảnh vừa gắn thêm, giảng viên vừa sửa) → để lượt sau dựng lại từ bản mới
    else if (typeof now !== "string" || now.trim() !== c.to.trim()) return { action: "stale", todo: [] };
  }
  return { action: todo.length ? "apply" : "done", todo };
}
