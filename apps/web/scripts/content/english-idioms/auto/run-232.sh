#!/bin/sh
# Chạy trên 232 như dịch vụ systemd của người dùng: dịch khoá English Idioms đến hết, đoạn chưa đạt thì thử lại mỗi giờ.
cd "$HOME/idiom-auto" || exit 1
while :; do
  IP=$(docker inspect vllm-qwen35 --format '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' 2>/dev/null | awk '{print $1}')
  if [ -n "$IP" ] && QWEN_BASE="http://$IP:8000/v1" PARALLEL="${PARALLEL:-10}" python3 -u code/auto/translate_auto.py data/dump.json outbox; then sleep 3600; else echo "máy dịch chưa sẵn, thử lại sau"; sleep 300; fi
done
