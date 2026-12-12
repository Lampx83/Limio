"""Gắn mã giáo trình vào việc gửi Vidgen (thầy Lâm duyệt 12/12/2026: ưu tiên GPU theo giáo trình).

Vidgen xếp việc GPU theo thứ tự giáo trình đang chạy của Limio; muốn được xếp đúng, mỗi việc `POST /jobs` và `POST /images` phải mang `course`.
Hàm thuần, không đụng mạng; `vidgen.call` gọi nó trước khi gửi. Việc đã có `course` thì giữ nguyên.
"""

def with_course(method, path, body, course):
    if not course or method != "POST" or not isinstance(body, dict):
        return body
    if path.split("?")[0].rstrip("/") not in ("/jobs", "/images"):
        return body
    if isinstance(body.get("jobs"), list):
        return {**body, "jobs": [{**j, "course": j.get("course") or course} if isinstance(j, dict) else j for j in body["jobs"]]}
    return {**body, "course": body.get("course") or course}
