"use client";

import { useState, useTransition } from "react";
import { publishAction } from "../actions";

/** Bước 6. Còn việc dang dở thì hỏi lại trước khi đăng. */
export function PublishButton({ courseId, unfinished }: { courseId: string; unfinished: number }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-primary"
        disabled={pending}
        onClick={() => {
          if (unfinished && !window.confirm(`Còn ${unfinished} việc chưa xong. Vẫn đăng khoá?`)) return;
          setFailed(false);
          start(async () => {
            try {
              await publishAction(courseId);
            } catch {
              setFailed(true);
            }
          });
        }}
      >
        {pending ? "Đang đăng…" : "Đăng khoá"}
      </button>
      {failed && <p className="banner-danger" role="alert">Chưa đăng được. Mở trang soạn khoá để xem khoá còn thiếu gì.</p>}
    </>
  );
}
