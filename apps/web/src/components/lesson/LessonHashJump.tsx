"use client";

import { useEffect } from "react";
import { jumpToHash } from "@/lib/lessonTodo";

/** Mở bài bằng link có «#mục» thì tới đúng mục đó, dù nội dung bài dựng muộn. */
export default function LessonHashJump() {
  useEffect(() => jumpToHash(window), []);
  return null;
}
