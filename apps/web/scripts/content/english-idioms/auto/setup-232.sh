#!/bin/sh
# Cài (hoặc cài lại) dịch vụ dịch khoá trên 232. systemd của người dùng codelab (đã bật linger) nên tự chạy lại sau khi máy khởi động.
# 224 không vào được cổng riêng của 232 (chỉ 22/80/443), nên bản dịch (outbox/memory.json) được chép sang 224 một lần sau khi dịch xong.
# Gỡ: systemctl --user disable --now idiom-translate
set -e
mkdir -p "$HOME/.config/systemd/user" "$HOME/idiom-auto/outbox"
unit() {
  cat > "$HOME/.config/systemd/user/$1.service" <<U
[Unit]
Description=$2

[Service]
ExecStart=$3
Restart=always
RestartSec=30
StandardOutput=append:$HOME/idiom-auto/$1.log
StandardError=append:$HOME/idiom-auto/$1.log

[Install]
WantedBy=default.target
U
}
unit idiom-translate "Dich khoa English Idioms" "/bin/sh $HOME/idiom-auto/code/auto/run-232.sh"
systemctl --user daemon-reload
systemctl --user enable --now idiom-translate
systemctl --user --no-pager is-active idiom-translate
