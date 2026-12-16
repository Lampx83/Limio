"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/apiUrl";

const ERRORS: Record<string, string> = {
  title: "Tên khoá cần từ 1 đến 200 chữ.",
  brief: "Ghi ngắn gọn khoá dạy gì, cho ai (tối đa 5.000 chữ).",
  file_too_large: "Tệp quá 10 MB.",
  unsupported_file_type: "Chỉ nhận tệp Word (.docx), PDF, .txt hoặc .md.",
  no_text_in_file: "Không đọc được chữ trong tệp (PDF chụp ảnh thì chưa đọc được).",
  forbidden: "Chỉ quản trị mới tạo được khoá ở đây.",
};

export function NewCourseForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(apiUrl("/api/admin/tao-khoa"), { method: "POST", body: new FormData(e.currentTarget) });
      const data = (await res.json().catch(() => ({}))) as { courseId?: string; error?: string };
      if (res.ok && data.courseId) {
        window.location.href = apiUrl(`/admin/tao-khoa/${data.courseId}`);
        return;
      }
      setError(ERRORS[data.error ?? ""] ?? "Chưa tạo được khoá. Thử lại.");
    } catch {
      setError("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">Tên khoá</label>
        <input id="title" name="title" className="input w-full" required maxLength={200} placeholder="Xác suất cơ bản cho sinh viên kinh tế" />
      </div>
      <div>
        <label className="label" htmlFor="brief">Dạy cái gì, cho ai</label>
        <textarea id="brief" name="brief" className="input w-full" rows={4} required maxLength={5000} placeholder="Sinh viên năm 2, chưa học xác suất. Học xong tính được xác suất và đọc được kết quả thống kê." />
      </div>
      <div>
        <label className="label" htmlFor="file">Đề cương hoặc giáo trình có sẵn (không bắt buộc)</label>
        <input id="file" name="file" type="file" accept=".docx,.pdf,.txt,.md" className="block w-full text-sm" />
        <p className="mt-1 text-sm text-muted">Word, PDF, .txt hoặc .md, tối đa 10 MB.</p>
      </div>
      {error && <p role="alert" className="banner-danger">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Đang tạo" : "Tạo khoá, sang dàn bài"}</button>
    </form>
  );
}
