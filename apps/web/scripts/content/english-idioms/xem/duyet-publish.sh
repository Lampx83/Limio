#!/bin/bash
# Làm mới trang «Duyệt nhanh» (https://limio.vn/read/english-idioms-xem/duyet.html). Chạy trên máy có ssh tới 232 và 224.
# 232 dựng dữ liệu và dịch phần mới; gói chuyển sang 224 qua NAS1 bằng đường dẫn ký hạn 30 phút (hai máy không ssh
# thẳng được sang nhau, và không kéo dữ liệu qua máy đang gõ lệnh).
#   bash duyet-publish.sh [--no-translate]
# Đăng tay này cần khi đổi mã trang. Ảnh, phim làm lại thì trang tự cập nhật: dịch vụ idiom-duyet trên 232
# (duyet_auto.py) gửi phần đổi, cron trên 224 (../video/fetch_duyet.py) đăng. Script này cài và khởi động lại cả hai.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ssh -n 232 'mkdir -p ~/idiom-duyet/code ~/idiom-duyet/out ~/idiom-duyet/send'
scp -q "$HERE/duyet_build.py" "$HERE/duyet.html" "$HERE/duyet_auto.py" "$HERE/../media/vidgen.py" "$HERE/../media/course_tag.py" 232:idiom-duyet/code/
scp -q "$HERE/idiom-duyet.service" 232:.config/systemd/user/
scp -q "$HERE/up-duyet.sh" "$HERE/upload-duyet.ts" 224:
ssh -n 224 'mkdir -p ~/duyet-idioms'
scp -q "$HERE/up-xem.sh" 224:duyet-idioms/
scp -q "$HERE/xem.html" "$HERE/build_xem.py" "$HERE/cau_lenh.py" 232:idiom-film/code-b/xem/
scp -q "$HERE/../video/fetch_duyet.py" 224:services/idiom-media/english-idioms/video/
URL=$(ssh -n 232 "set -e; cd ~/idiom-duyet/code; flock ~/idiom-duyet/build.lock nice -n 10 python3 duyet_build.py ${1:-} >&2
  tar -C ~/idiom-duyet/out -cf ~/idiom-duyet/send/duyet.tar .
  set -a; . ~/vidgen-render/nas.env; set +a; export MC_CONFIG_DIR=\$(mktemp -d); trap 'rm -rf \"\$MC_CONFIG_DIR\"' EXIT
  MC=~/vidgen-render/bin/mc
  \$MC --no-color cp --quiet ~/idiom-duyet/send/duyet.tar nas/vidgen/tam/duyet-idioms.tar >/dev/null
  \$MC --no-color share download --json --expire 30m nas/vidgen/tam/duyet-idioms.tar | python3 -c 'import json,sys; print(json.load(sys.stdin)[\"share\"])'")
printf '%s\n' "$URL" | ssh 224 'set -e; read -r U; mkdir -p ~/duyet-idioms/out; mv ~/up-duyet.sh ~/upload-duyet.ts ~/duyet-idioms/; cd ~/duyet-idioms
  curl -sSf --connect-timeout 8 -m 600 -o duyet.tar "$U"; tar -C out -xf duyet.tar
  bash up-duyet.sh ~/duyet-idioms/out ~/duyet-idioms/upload-duyet.ts'
# bản vừa đăng tay coi như đã đăng, rồi bật vòng tự cập nhật và cron đăng trên 224
ssh -n 232 'set -e; python3 ~/idiom-duyet/code/duyet_auto.py --seed; systemctl --user daemon-reload; systemctl --user enable -q idiom-duyet; systemctl --user restart idiom-duyet'
ssh -n 224 'set -e; crontab -l > ~/duyet-idioms/crontab.truoc; crontab -l | grep -q "# idiom-duyet" || { crontab -l; echo "*/10 * * * * cd /home/codelab/services/idiom-media/english-idioms/video && flock -n /tmp/idiom-duyet.lock flock -w 600 /tmp/limio-nhap-224.lock python3 fetch_duyet.py >> duyet.log 2>&1 # idiom-duyet (trang Duyệt nhanh tự cập nhật)"; } | crontab -'
