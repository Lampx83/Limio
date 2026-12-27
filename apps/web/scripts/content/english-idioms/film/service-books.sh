#!/bin/sh
# Trên 232: ảnh phim Book 2–35 (thầy 09/12/2026: «làm ảnh hết cho Limio, 2 máy dồn sức cho ảnh»; phim làm sau khi ảnh xong).
# Tách khỏi luồng Book 1 (idiom-film): mã ở ~/idiom-film/code-b, kết quả ở ~/idiom-film/out-b, thợ riêng tên limio-idiom-books.
#   service-books.sh install   cài và bật hai dịch vụ: idiom-books-gen (soạn kịch bản bằng Qwen) và idiom-books-film (ảnh qua hàng Vidgen)
set -e
ROOT="$HOME/idiom-film"
CODE="$ROOT/code-b/film"
if [ "$1" = film ]; then
  cd "$CODE"
  mkdir -p "$ROOT/out-b"
  [ -e "$ROOT/out-b/bo-nhan-vat" ] || ln -s ../out/bo-nhan-vat "$ROOT/out-b/bo-nhan-vat"
  [ -e "$ROOT/out-b/thu-vien.json" ] || cp "$ROOT/out/thu-vien.json" "$ROOT/out-b/thu-vien.json"
  # Từ 3 ảnh chờ, FIT1 và DATCOM1 thôi quay clip (phim HSK) để vẽ cho hết ảnh. Khung phim nay chỉ còn vẽ lại, đi trước lượt quay rất xa: gửi 2 một lúc.
  export GENAI_LOCAL=1 FILM_OUT="$ROOT/out-b" IMAGES_VIA=vidgen FILM_KIND=idiom-film-b FILM_WORKER=limio-idiom-books API_INFLIGHT="${API_INFLIGHT:-2}"
  KEYS=$(python3 book_keys.py)
  [ -n "$KEYS" ] || { echo "chưa có books/bNN.json"; sleep 300; exit 1; }
  exec python3 -u worker.py keys $KEYS
fi
if [ "$1" = gen ]; then
  cd "$CODE"
  exec python3 -u books_loop.py
fi
[ "$1" = install ] || { echo "dùng: $0 install|film|gen"; exit 2; }
mkdir -p "$HOME/.config/systemd/user"
for s in film gen; do
cat > "$HOME/.config/systemd/user/idiom-books-$s.service" <<U
[Unit]
Description=Anh phim Book 2-35 English Idioms ($s)

[Service]
ExecStart=/bin/sh $CODE/service-books.sh $s
Restart=on-failure
RestartSec=60
StandardOutput=append:$ROOT/books-$s.log
StandardError=append:$ROOT/books-$s.log

[Install]
WantedBy=default.target
U
done
systemctl --user daemon-reload
systemctl --user enable --now idiom-books-film idiom-books-gen
