#!/bin/bash
# Làm mới trang «Duyệt nhanh» (https://limio.vn/read/english-idioms-xem/duyet.html). Chạy trên máy có ssh tới 232 và 224.
# 232 dựng dữ liệu và dịch phần mới; gói chuyển sang 224 qua NAS1 bằng đường dẫn ký hạn 30 phút (hai máy không ssh
# thẳng được sang nhau, và không kéo dữ liệu qua máy đang gõ lệnh).
#   bash duyet-publish.sh [--no-translate]
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ssh -n 232 'mkdir -p ~/idiom-duyet/code ~/idiom-duyet/out ~/idiom-duyet/send'
scp -q "$HERE/duyet_build.py" "$HERE/duyet.html" 232:idiom-duyet/code/
scp -q "$HERE/up-duyet.sh" "$HERE/upload-duyet.ts" 224:
URL=$(ssh -n 232 "set -e; cd ~/idiom-duyet/code; nice -n 10 python3 duyet_build.py ${1:-} >&2
  tar -C ~/idiom-duyet/out -cf ~/idiom-duyet/send/duyet.tar .
  set -a; . ~/vidgen-render/nas.env; set +a; export MC_CONFIG_DIR=\$(mktemp -d); trap 'rm -rf \"\$MC_CONFIG_DIR\"' EXIT
  MC=~/vidgen-render/bin/mc
  \$MC --no-color cp --quiet ~/idiom-duyet/send/duyet.tar nas/vidgen/tam/duyet-idioms.tar >/dev/null
  \$MC --no-color share download --json --expire 30m nas/vidgen/tam/duyet-idioms.tar | python3 -c 'import json,sys; print(json.load(sys.stdin)[\"share\"])'")
printf '%s\n' "$URL" | ssh 224 'set -e; read -r U; mkdir -p ~/duyet-idioms/out; mv ~/up-duyet.sh ~/upload-duyet.ts ~/duyet-idioms/; cd ~/duyet-idioms
  curl -sSf --connect-timeout 8 -m 600 -o duyet.tar "$U"; tar -C out -xf duyet.tar
  bash up-duyet.sh ~/duyet-idioms/out ~/duyet-idioms/upload-duyet.ts'
