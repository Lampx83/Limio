"""Tách chữ tiếng Việt khỏi nội dung khoá English Idioms và đặt bản tiếng Anh vào lại, không đụng cấu trúc.

Một đoạn dịch = phần trong của một khối (đoạn văn, ô bảng, mục danh sách…) hoặc giá trị một thuộc tính hiện cho người đọc.
Thẻ nằm trong đoạn được đổi thành mã ngắn <x1>…</x1> để máy dịch không phải chép lại chuỗi style dài, rồi trả về đúng thẻ cũ.
Khoá của bộ nhớ dịch chính là chuỗi nguồn đã đổi mã; câu mẫu lặp khắp khoá chỉ dịch một lần. Hàm thuần, không gọi mạng.
"""
import re

VIET = re.compile("[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]", re.I)
ALLOWED = ("café", "Café", "fiancé", "fiancée", "résumé", "cliché", "naïve", "déjà vu", "à la", "touché", "protégé")
UNMARKED = {"Sai"}                                   # đáp án đúng/sai: từ Việt không dấu
STRUCT = {"p", "li", "td", "th", "h1", "h2", "h3", "h4", "div", "section", "nav", "aside", "ul", "ol", "table", "thead", "tbody", "tr",
          "figure", "figcaption", "summary", "details", "blockquote", "audio", "video"}
VOID = {"img", "br", "hr", "input", "source", "track", "meta", "wbr"}
ATTRS = re.compile(r'(\s(?:alt|aria-label|title|placeholder)=")([^"]*)(")')
TAG = re.compile(r"<!--.*?-->|<[^>]+>", re.S)
TOKEN = re.compile(r"</?x\d+/?>")

FIXED = {"Đúng": "True", "Sai": "False", "Tiếng Việt": "English", "Nghĩa tiếng Việt": "Meaning"}
PATTERNS = [
    (r"^Bài (\d+) · (.+?) — .+$", r"Lesson \1 · \2"),
    (r"^Luyện tập · Bài (\d+): (.+)$", r"Practice · Lesson \1: \2"),
    (r"^Ôn tập (\d+)$", r"Review \1"),
    (r"^Kiểm tra làm chủ · bài (\d+[–-]\d+)$", r"Mastery test · Lessons \1"),
    (r"^Kiểm tra làm chủ (\d+[–-]\d+)$", r"Mastery test \1"),
    (r"^Kiểm tra làm chủ$", r"Mastery test"),
    (r"^Minh hoạ: ([^<]+)$", r"Illustration: \1"),
    # câu đã kèm định nghĩa tiếng Anh: bỏ phần nghĩa tiếng Việt
    (r"^Đáp án: “([^”]+)” — [^()]+?\. \((.+?)\.?\)$", r"Answer: “\1” — \2."),
    (r"^Dạng đầy đủ: “([^”]+)” — [^()]+?\. \((.+?)\.?\)$", r"Full form: “\1” — \2."),
]
EXAMPLE = re.compile(r"^(.+(?:[.!?…”\"']|&quot;)) — <x(\d+)>[^<]*</x\2>$", re.S)   # câu ví dụ tiếng Anh kèm bản dịch
REGISTER = re.compile(r"^<x1>Tiếng Việt:</x1> [^<]*?·\s+<x2>([^<]+)</x2>$")        # dòng nghĩa tiếng Việt + nhãn sắc thái


def strip_allowed(text):
    for word in ALLOWED:
        text = text.replace(word, "")
    return text


def is_vi(text):
    return text.strip() in UNMARKED or bool(VIET.search(strip_allowed(text)))


def rule(text):
    """Câu mẫu đổi được bằng luật; None nghĩa là phải dịch."""
    s = text.strip()
    if s in FIXED:
        return FIXED[s]
    example = EXAMPLE.match(s)
    if example and not is_vi(example.group(1)):
        return example.group(1)
    for pattern, to in PATTERNS:
        if re.match(pattern, s):
            out = re.sub(pattern, to, s)
            return out if not is_vi(out) else None
    return None


# ------------------------------------------------------------------ cây thẻ
class Node:
    def __init__(self, tag, start, inner):
        self.tag, self.start, self.inner, self.end, self.children = tag, start, inner, None, []


def parse(html):
    root = Node("", 0, 0)
    root.end = len(html)
    stack = [root]
    for m in TAG.finditer(html):
        t = m.group(0)
        if t.startswith("<!"):
            continue
        name = re.match(r"</?\s*([a-zA-Z0-9]+)", t)
        if not name:
            continue
        name = name.group(1).lower()
        if t.startswith("</"):
            for i in range(len(stack) - 1, 0, -1):
                if stack[i].tag == name:
                    stack[i].end = m.start()
                    del stack[i:]
                    break
            continue
        node = Node(name, m.start(), m.end())
        stack[-1].children.append(node)
        if name in VOID or t.endswith("/>"):
            node.end = m.end()
        else:
            stack.append(node)
    for node in stack[1:]:
        node.end = len(html)
    return root


def has_struct(node):
    return any(c.tag in STRUCT or has_struct(c) for c in node.children)


def spans(html):
    """Các khoảng (bắt đầu, kết thúc) phải dịch nguyên khối hoặc nguyên đoạn chữ."""
    found = []

    def keep(a, b):
        chunk = html[a:b]
        lead, trail = len(chunk) - len(chunk.lstrip()), len(chunk) - len(chunk.rstrip())
        a, b = a + lead, b - trail
        if a < b and is_vi(TAG.sub(" ", html[a:b])):
            found.append((a, b))

    def walk(node):
        if not has_struct(node):
            keep(node.inner, node.end)
            return
        at = node.inner
        for child in node.children:
            keep(at, child.start)                      # chữ nằm trực tiếp giữa các khối con
            if child.tag not in VOID:
                walk(child)
            close = html.find(">", child.end) + 1 if child.end < len(html) and html.startswith("</", child.end) else child.end
            at = max(close, child.inner)
        keep(at, node.end)

    walk(parse(html))
    return found


def encode(chunk):
    """Đổi thẻ trong đoạn thành <xN>; trả (chuỗi nguồn, bảng mã → thẻ)."""
    table, open_stack, n = {}, [], [0]

    def swap(m):
        t = m.group(0)
        name = re.match(r"</?\s*([a-zA-Z0-9]*)", t).group(1).lower()
        if t.startswith("</"):
            for i in range(len(open_stack) - 1, -1, -1):
                if open_stack[i][0] == name:
                    num = open_stack.pop(i)[1]
                    table[f"</x{num}>"] = t
                    return f"</x{num}>"
        n[0] += 1
        if name in VOID or t.endswith("/>") or t.startswith("<!"):
            table[f"<x{n[0]}/>"] = t
            return f"<x{n[0]}/>"
        open_stack.append((name, n[0]))
        table[f"<x{n[0]}>"] = t
        return f"<x{n[0]}>"

    return TAG.sub(swap, chunk), table


def decode(text, table):
    return TOKEN.sub(lambda m: table.get(m.group(0), m.group(0)), text)


def lookup(source, tm):
    """(tiếng Anh, "") hoặc (None, chuỗi còn phải dịch). Dòng nghĩa tiếng Việt chỉ giữ lại nhãn sắc thái."""
    line = REGISTER.match(source.strip())
    if line:
        labels = line.group(1).strip()
        out = tm.get(labels)
        return (None, labels) if out is None else (f"<x1>Register:</x1> <x2>{out}</x2>", "")
    out = rule(source) or tm.get(source)
    return (None, source) if out is None else (out, "")


def attr_escape(text):
    return text.replace('"', "&quot;").replace("<", "&lt;").replace(">", "&gt;")


def apply_html(html, tm):
    """Trả (html tiếng Anh, danh sách chuỗi nguồn chưa có bản dịch)."""
    missing = []

    def attr(m):
        value = m.group(2)
        if not is_vi(value):
            return m.group(0)
        out = rule(value) or tm.get(value)
        if out is None:
            missing.append(value)
            return m.group(0)
        return m.group(1) + attr_escape(out.replace("&quot;", '"')) + m.group(3)

    html = TAG.sub(lambda t: ATTRS.sub(attr, t.group(0)), html)
    pieces, at = [], 0
    for a, b in spans(html):
        source, table = encode(html[a:b])
        out, wanted = lookup(source, tm)
        if out is None:
            missing.append(wanted)
            out = source
        pieces += [html[at:a], decode(out, table)]
        at = b
    return "".join(pieces) + html[at:], missing


def collect_html(html):
    """Mọi chuỗi nguồn cần máy dịch, theo thứ tự xuất hiện, không trùng."""
    return list(dict.fromkeys(apply_html(html, {})[1]))


def apply_field(value, tm):
    """Một trường chữ (tên bài, đề câu hỏi, nhãn đáp án…): chữ thường hoặc HTML."""
    if not value:
        return value, []
    if not TAG.search(value):
        if not is_vi(value):
            return value, []
        out = rule(value) or tm.get(value.strip())
        return (value, [value.strip()]) if out is None else (out, [])
    return apply_html(value, tm)


def collect_field(value):
    return list(dict.fromkeys(apply_field(value, {})[1]))


QUOTED = re.compile(r"“([^”]+)”")


def valid(source, out):
    """'' nếu bản dịch dùng được; ngược lại là lý do (gửi lại cho máy dịch)."""
    if not out or not out.strip():
        return "bản dịch rỗng"
    if is_vi(out):
        return "còn chữ tiếng Việt"
    if re.search(r"(?i)(tiếng|người) Việt", source) and "vietnamese" in out.lower():
        return "khoá dành cho người học quốc tế: không nhắc tiếng Việt hay người Việt (bài tập viết thì viết bằng tiếng Anh)"
    if sorted(TOKEN.findall(source)) != sorted(TOKEN.findall(out)):
        return "thẻ <x…> không giữ đủ"
    if re.search(r"[<>]", TOKEN.sub("", out)) and not re.search(r"[<>]", TOKEN.sub("", source)):
        return "thêm dấu < > lạ, có thể là thẻ hỏng"
    if len(re.findall(r"_{2,}", source)) != len(re.findall(r"_{2,}", out)):
        return "mất hoặc thêm chỗ trống ____"
    low = out.lower().replace("’", "'")
    for phrase in QUOTED.findall(source):
        plain = TOKEN.sub("", phrase)
        if not VIET.search(plain) and plain.lower().replace("’", "'").strip(" .!?,") not in low:
            return f"mất cụm tiếng Anh trong ngoặc: {plain}"
    if len(out) > 3 * len(source) + 60:
        return "bản dịch dài bất thường, có thể thêm ý"
    return ""
