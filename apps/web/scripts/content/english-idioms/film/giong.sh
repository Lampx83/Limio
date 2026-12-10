#!/bin/sh
# Trên 232: đổi giọng các clip về giọng mẫu của từng nhân vật (xem giong.py).   bash giong.sh bai601a-c1 bai601a-c3 …
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
W="${GIONG_W:-$HOME/idiom-film/giong}"
COSY=/data/data/models/cosyvoice
mkdir -p "$W"
export GIONG_W="$W"

listen() {   # ảnh có Whisper và ECAPA
  docker run --rm --network none --cpus 16 --user "$(id -u):$(id -g)" -e HOME=/tmp -e HF_HOME=/hf -e HF_HUB_OFFLINE=1 -e GIONG_W=/w \
    -v "$W":/w -v "$HERE":/code:ro -v "$HOME/vidgen-render/voiceclone/hf":/hf:ro vidgen-voiceclone-eval:1 python /code/giong.py "$1"
}

python3 "$HERE/giong.py" lap "$@"
[ "$(python3 "$HERE/giong.py" con)" = 0 ] && exit 0
listen nghe
docker run --rm --network none --cpus 16 --user "$(id -u):$(id -g)" -e HOME=/tmp -e HF_HUB_OFFLINE=1 -e GIONG_W=/w \
  -v "$W":/w -v "$HERE":/code:ro -v "$COSY/src":/work/src:ro -v "$COSY/pretrained_models":/work/pretrained:ro -v "$COSY/wetext":/models/wetext:ro \
  cosyvoice-cpu:1 python3 /code/giong.py doi
listen do
python3 "$HERE/giong.py" ghep
