"""Khuôn dữ liệu cho khoá English Idioms (tự học).

Mỗi thành ngữ = một I(...). Mỗi bài = một L(...) gồm đúng 4 thành ngữ.
build.py đọc data_ch*.py rồi sinh manifest cho `pnpm import:course`.
"""

def I(i, m, v, r, e, t, c, k, g):
    """
    i  thành ngữ (dạng chuẩn, hiện trên thẻ và đáp án)
    m  nghĩa tiếng Anh (tự diễn đạt lại, ngắn)
    v  nghĩa tiếng Việt (ngắn, ≤ ~60 ký tự — dùng cả trong câu nối cặp)
    r  sắc thái: "thân mật · danh từ", "Anh-Anh · hơi cũ"...
    e  [(en, vi), (en, vi)] hai câu ví dụ; thành ngữ nằm trong câu
    t  mẹo: mặc định = cách nhớ; "!..." = bẫy thường gặp; "~..." = lưu ý
    c  tình huống tiếng Anh (KHÔNG chứa thành ngữ) → chọn thành ngữ
    k  (câu có dùng thành ngữ, đúng?, giải thích tiếng Việt) → đúng/sai
    g  (câu có ____ chứa phần thiếu của thành ngữ, [đáp án]) → điền từ
    """
    return dict(i=i, m=m, v=v, r=r, e=e, t=t, c=c, k=k, g=g)


def L(n, topic, vi, hook, idioms, speak, sumry):
    """speak = (đề bài tiếng Việt, câu mẫu tiếng Anh); sumry = [2 ý]"""
    return dict(n=n, topic=topic, vi=vi, hook=hook, idioms=idioms, speak=speak, sum=sumry)
