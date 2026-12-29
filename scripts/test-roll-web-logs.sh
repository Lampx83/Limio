#!/usr/bin/env bash
# Kiểm roll-web.sh giữ lại nhật ký của bản web cũ trước khi gỡ, và lưu hỏng thì vẫn deploy được. Dùng docker giả, không cần máy chủ.
set -euo pipefail
cd "$(dirname "$0")/.."
T=$(mktemp -d)
mkdir -p "$T/bin"
cat > "$T/bin/docker" <<'D'
#!/usr/bin/env bash
echo "$*" >> "$FAKE/calls"
case "$*" in
  *"ps -a -q web"*) if [ -f "$FAKE/up" ]; then printf 'old1\nnew1\n'; else echo old1; fi ;;
  *" up -d "*) touch "$FAKE/up" ;;
  "logs old1") echo "⨯ Error: hong gi do"; echo "loi o stderr" >&2 ;;
esac
D
chmod +x "$T/bin/docker"
touch "$T/env"
run() { # $1 = thư mục lưu nhật ký
  mkdir -p "$T/$2"
  FAKE="$T/$2" PATH="$T/bin:$PATH" ENV_FILE="$T/env" COMPOSE_FILE=x.yml WEB_REPLICAS=1 SETTLE=0 WEB_LOG_DIR="$1" bash docker/deploy/roll-web.sh >/dev/null
}

run "$T/logs" a
f=$(ls "$T"/logs/web-*-old1.log.gz) || { echo "HỎNG: không lưu nhật ký"; exit 1; }
gunzip -c "$f" | grep -q "hong gi do" && gunzip -c "$f" | grep -q "loi o stderr" || { echo "HỎNG: nhật ký thiếu dòng"; exit 1; }
[ "$(grep -n '^logs old1' "$T/a/calls" | cut -d: -f1)" -lt "$(grep -n '^rm old1' "$T/a/calls" | cut -d: -f1)" ] || { echo "HỎNG: lưu sau khi gỡ"; exit 1; }

touch "$T/chan" # tệp nằm chỗ thư mục: mkdir sẽ lỗi
run "$T/chan" b || { echo "HỎNG: lưu nhật ký lỗi làm đứt deploy"; exit 1; }
grep -q '^rm old1' "$T/b/calls" || { echo "HỎNG: không gỡ bản cũ"; exit 1; }
echo "roll-web: giữ nhật ký ĐẠT"
