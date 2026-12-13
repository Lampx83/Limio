#!/usr/bin/env bash
# Kiểm cổng "Wait for CI to pass" của .github/workflows/deploy.yml bằng GitHub API giả.
# Chạy đúng đoạn lệnh nằm trong workflow (không chép lại), nên sửa workflow là bài thử thấy ngay.
#
#   bash scripts/test-deploy-gate.sh
set -uo pipefail
cd "$(dirname "$0")/.."
T=$(mktemp -d)
FAIL=0

# Lấy khối `run: |` của bước "Wait for CI to pass", bỏ thụt đầu dòng.
awk '
  /- name: Wait for CI to pass/ { step = 1 }
  step && /^        run: \|/    { body = 1; next }
  body && /^      - name:/      { exit }
  body                          { sub(/^          /, ""); print }
' .github/workflows/deploy.yml > "$T/gate.sh"
[ -s "$T/gate.sh" ] || { echo "không tách được đoạn lệnh từ deploy.yml"; exit 1; }

mkdir "$T/bin"
cat > "$T/bin/curl" <<'FAKE'
#!/usr/bin/env bash
out=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out=$2; shift 2 ;;
    -w|-H) shift 2 ;;
    -*) shift ;;
    *) url=$1; shift ;;
  esac
done
case "$url" in
  *branches/main*) f=branch ;;
  *deploy.yml/runs*) f=deploys ;;
  *ci.yml/runs*) f=ciruns ;;
  *ci.yml) f=workflow ;;
  *) printf 404; exit 0 ;;
esac
cp "$FIXTURES/$f.json" "$out"
printf 200
FAKE
printf '#!/bin/sh\nexit 0\n' > "$T/bin/sleep"
chmod +x "$T/bin/curl" "$T/bin/sleep"

SHA=aaaa
NEW=bbbb

# run <tên> <đầu nhánh main> <kết luận CI> <các lượt deploy (JSON)> <mã thoát mong đợi> <skip mong đợi: true|no>
run() {
  local name=$1 tip=$2 concl=$3 deploys=$4 want_code=$5 want_skip=$6
  local d="$T/case"; rm -rf "$d"; mkdir "$d"
  echo "{\"commit\":{\"sha\":\"$tip\"}}" > "$d/branch.json"
  echo '{"state":"active"}' > "$d/workflow.json"
  echo "{\"total_count\":1,\"workflow_runs\":[{\"status\":\"completed\",\"conclusion\":\"$concl\"}]}" > "$d/ciruns.json"
  echo "{\"workflow_runs\":$deploys}" > "$d/deploys.json"
  : > "$d/output"
  env -i PATH="$T/bin:$PATH" FIXTURES="$d" GITHUB_SHA=$SHA GITHUB_RUN_NUMBER=10 GITHUB_OUTPUT="$d/output" \
    GH_TOKEN=x BRANCH_API=https://api/branches/main WORKFLOW_API=https://api/workflows/ci.yml \
    RUNS_API="https://api/workflows/ci.yml/runs?head_sha=$SHA" \
    DEPLOY_RUNS_API="https://api/workflows/deploy.yml/runs?branch=main" \
    bash -e "$T/gate.sh" > "$d/log" 2>&1
  local code=$? skip=no
  grep -q '^skip=true$' "$d/output" && skip=true
  if [ "$code" = "$want_code" ] && [ "$skip" = "$want_skip" ]; then
    echo "ok    $name"
  else
    echo "HỎNG  $name (mã $code, skip=$skip; mong mã $want_code, skip=$want_skip)"
    sed 's/^/        /' "$d/log" | tail -4
    FAIL=1
  fi
}

SELF='{"run_number":10,"status":"in_progress","conclusion":null}'
older='{"run_number":9,"status":"completed","conclusion":"success"}'
newer() { echo "{\"run_number\":11,\"status\":\"$1\",\"conclusion\":$2}"; }

run "main chưa đổi, CI xanh → deploy"                 $SHA success "[$SELF,$older]" 0 no
# Lỗi ngày 13/12: PR 482 bị bỏ vì sau nó chỉ có commit đụng apps/web/scripts, không sinh lượt deploy nào.
run "main thêm commit không sinh lượt deploy → deploy" $NEW success "[$SELF,$older]" 0 no
run "đã có lượt deploy mới hơn đang chờ → bỏ qua"      $NEW success "[$(newer queued null),$SELF]" 0 true
run "đã có lượt deploy mới hơn thành công → bỏ qua"    $NEW success "[$(newer completed '"success"'),$SELF]" 0 true
run "lượt mới hơn đã bị huỷ → vẫn deploy"             $NEW success "[$(newer completed '"cancelled"'),$SELF]" 0 no
run "lượt mới hơn đã hỏng → vẫn deploy"               $NEW success "[$(newer completed '"failure"'),$SELF]" 0 no
run "CI đỏ → dừng"                                    $SHA failure "[$SELF]" 1 no
run "CI bị huỷ vì có lượt mới hơn → bỏ qua"           $NEW cancelled "[$(newer queued null),$SELF]" 0 true
run "CI bị huỷ mà không có lượt mới → dừng"           $NEW cancelled "[$SELF]" 1 no

rm -rf "$T"
[ "$FAIL" = 0 ] && echo "cổng deploy: đạt" || echo "cổng deploy: HỎNG"
exit $FAIL
