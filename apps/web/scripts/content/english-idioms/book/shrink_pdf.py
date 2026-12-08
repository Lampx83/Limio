"""Nén bản in book.pdf thành tệp tải về cho người đọc (nút PDF trên sách lật).

  python3 shrink_pdf.py <book.pdf> <ra.pdf> [cạnh dài tối đa, mặc định 1600] [chất lượng JPEG, mặc định 72]

Bản in (render.py --pdf) giữ ảnh gốc nên nặng ~250 MB. Ở đây mỗi ảnh được thu về tối đa `cạnh` điểm ảnh và lưu JPEG; chữ, khung và mã QR
vẫn là vector nên giữ nét, quét được. Cần pypdf và Pillow (cài tạm trong container dùng một lần, xem auto_book.make_download_pdf).
"""
import io
import sys

from PIL import Image
from pypdf import PdfReader, PdfWriter


def shrink(src, dst, edge=1600, quality=72):
    writer = PdfWriter(clone_from=PdfReader(src))
    for page in writer.pages:
        for img in page.images:
            pic = img.image
            if pic is None:
                continue
            if max(pic.size) > edge:
                pic.thumbnail((edge, edge), Image.LANCZOS)
            if pic.mode not in ("RGB", "L"):
                pic = pic.convert("RGB")
            try:
                img.replace(pic, quality=quality)
            except Exception as e:  # ảnh dạng lạ (mặt nạ, bảng màu): giữ nguyên, không làm hỏng trang
                print("giữ nguyên một ảnh:", type(e).__name__, flush=True)
        page.compress_content_streams()
    writer.compress_identical_objects()
    first = io.BytesIO()
    writer.write(first)
    # Ảnh nền giấy, khung trang lặp lại ở mọi trang (mỗi trang một bản, mặt nạ riêng): lượt một gộp mặt nạ, đọc lại tệp đã ghi thì
    # lượt hai mới gộp được chính các ảnh.
    # Bản 51: 155 MB → 70 MB sau lượt một → 16 MB sau lượt hai.
    again = PdfWriter(clone_from=PdfReader(first))
    again.compress_identical_objects()   # mặc định: gộp đối tượng trùng, bỏ đối tượng không ai dùng (tên tham số đổi qua các bản pypdf)
    buf = io.BytesIO()
    again.write(buf)
    with open(dst, "wb") as f:
        f.write(buf.getvalue())
    print("PDF tải về:", dst, f"{len(buf.getvalue()) / 1e6:.1f} MB", flush=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    shrink(args[0], args[1], int(args[2]) if len(args) > 2 else 1600, int(args[3]) if len(args) > 3 else 72)
