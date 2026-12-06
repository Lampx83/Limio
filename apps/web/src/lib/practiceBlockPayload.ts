/** Payload lưu từ form sửa khối "Bài luyện". Cờ `optional` chỉ ghi khi bật. */
export function practiceBlockPayload(title: string, optional: boolean): { title?: string; optional?: true } {
  return { title: title.trim() || undefined, optional: optional || undefined };
}
