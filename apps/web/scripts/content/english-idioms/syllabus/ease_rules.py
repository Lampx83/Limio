"""Độ dễ của một cụm = phần lớn là hay gặp trong đời thường, phần còn lại là đoán được nghĩa từ chữ. Hàm thuần."""
COMMON_WEIGHT = 0.7
#: cụm gần như nghĩa đen (xem bảng điểm 05/12): dễ thật nhưng không nên chiếm các bài đầu của một khoá thành ngữ
LITERAL = {"set the table", "clear the table", "take a seat", "wait one's turn", "up and down", "back and forth", "in a hurry",
           "at the very most", "clean one's plate", "mix and match"}
LITERAL_PENALTY = 1.5


def valid(rows, batch):
    """→ {mã: [common, clear]} cho những dòng chấm đúng khuôn (hai điểm nguyên 1–10)."""
    wanted = {i["id"] for i in batch}
    out = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("id") not in wanted:
            continue
        scores = [row.get("common"), row.get("clear")]
        if all(type(s) is int and 1 <= s <= 10 for s in scores):
            out[row["id"]] = scores
    return out


def combine(passes, ids):
    """Trung bình các lượt chấm → {mã: {common, clear, ease}}."""
    out = {}
    for key in ids:
        got = [p[key] for p in passes if key in p]
        if not got:
            raise ValueError(f"chưa có điểm cho {key}")
        common, clear = (sum(s[k] for s in got) / len(got) for k in (0, 1))
        out[key] = {"common": round(common, 2), "clear": round(clear, 2),
                    "ease": round(COMMON_WEIGHT * common + (1 - COMMON_WEIGHT) * clear, 2)}
    return out


def graded(pool, labels, ease):
    """Kho kèm nhóm tình huống và độ dễ, sẵn cho pack_easy."""
    return [{**i, **labels[i["id"]], "ease": round(ease[i["id"]]["ease"] - (LITERAL_PENALTY if i["i"] in LITERAL else 0), 2)} for i in pool]
