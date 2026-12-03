"""Bảng mô tả các phong cách để thầy chọn → <OUT>/<N>-phong-cach.md"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from options import OPTIONS
OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
L = [f"# {len(OPTIONS)} phong cách video để chọn (tất cả dùng chung một thành ngữ “under the weather” = trong người hơi ốm)", "",
     "Mỗi phương án là một kiểu làm video khác nhau. Chọn được phong cách nào thì áp cho các thành ngữ sau.", "",
     "Khung chung: cảnh **nghĩa đen** (diễn đúng mặt chữ) → cảnh **nghĩa bóng** (cùng nhân vật, nói câu thành ngữ) → cú lật. Hình không có chữ; phụ đề để thành tệp riêng, giải thích cách dùng nằm ở bài học.", "",
     "«Kiểu Pixar / Disney» chỉ là mô tả kiểu hình: nhân vật đều tự tạo; không đưa tên hãng vào tiêu đề hay quảng bá.", "",
     "| Số | Phong cách / kiểu video | Tên | Loại |", "|---|---|---|---|"]
L += [f"| {o['n']} | {o['style']} | {o['name']} | {'người thật' if o['kind'] == 'real' else 'hoạt hình'} |" for o in OPTIONS]
for o in OPTIONS:
    L += ["", f"## {o['n']}. {o['name']}", f"- Phong cách: {o['style']}. Nhân vật: {o['cast']}.", f"- Nghĩa đen: {o['den']}", f"- Nghĩa bóng: {o['bong']}", f"- Cú lật: {o['lat']}", f"- Điểm mạnh: {o['why']}"]
p = os.path.join(OUT, f"{len(OPTIONS)}-phong-cach.md"); open(p, "w").write("\n".join(L) + "\n"); print(p)
