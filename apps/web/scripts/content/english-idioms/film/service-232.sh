#!/bin/sh
# Trên 232: sinh phim nhà Rosie theo danh sách ở ~/idiom-film/keys.txt như dịch vụ systemd của người dùng (sống qua khởi động lại).
#   service-232.sh install   cài và bật dịch vụ idiom-film        service-232.sh run   (systemd gọi)
# Chạy mãi: sinh, soát (soat.py), sinh lại mục hỏng; đổi danh sách: sửa keys.txt rồi systemctl --user restart idiom-film.
set -e
ROOT="$HOME/idiom-film"
if [ "$1" = run ]; then
  cd "$ROOT/code/film"
  # khung phim bài đi hàng ảnh Vidgen (FIT1), 232 chỉ chạy clip LTX (thầy 07/12/2026); IMAGES_VIA= để quay về sinh khung trên 232
  export GENAI_LOCAL=1 FILM_OUT="$ROOT/out" IMAGES_VIA="${IMAGES_VIA-vidgen}" API_INFLIGHT="${API_INFLIGHT:-10}"
  # việc đang giữ dở từ lượt trước thì trả về hàng, không tính lần thử
  python3 -c 'from worker import call, KIND, WORKER
for j in call("GET", "/jobs?state=running&limit=20")["jobs"]:
    if j.get("kind") == KIND: call("POST", "/jobs/" + j["id"] + "/release", {"worker": WORKER, "note": "khởi động lại hàng sinh"})'
  exec python3 -u worker.py keys $(cat "$ROOT/keys.txt")
fi
[ "$1" = install ] || { echo "dùng: $0 install|run"; exit 2; }
test -s "$ROOT/keys.txt"
mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/idiom-film.service" <<U
[Unit]
Description=Sinh phim nha Rosie cho khoa English Idioms

[Service]
ExecStart=/bin/sh $ROOT/code/film/service-232.sh run
Restart=on-failure
RestartSec=60
StandardOutput=append:$ROOT/worker.log
StandardError=append:$ROOT/worker.log

[Install]
WantedBy=default.target
U
systemctl --user daemon-reload
systemctl --user enable --now idiom-film
sleep 8
systemctl --user --no-pager is-active idiom-film
