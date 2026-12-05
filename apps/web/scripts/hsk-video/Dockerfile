FROM python:3.12-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends ffmpeg fonts-noto-cjk fonts-noto-core >/dev/null && rm -rf /var/lib/apt/lists/* && pip install -q --no-cache-dir pillow==11.0.0
