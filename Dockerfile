FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PORT=4310 \
    PYTHONIOENCODING=utf-8 \
    PYTHONUTF8=1 \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    FFPROBE_PATH=/usr/bin/ffprobe

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python-is-python3 \
    python3-pip \
    ffmpeg \
    fontconfig \
    fonts-noto-core \
    fonts-dejavu-core \
    ca-certificates \
  && fc-cache -f \
  && pip3 install --no-cache-dir --break-system-packages yt-dlp edge-tts gTTS \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY . .
RUN npx vite build && npx tsc -p tsconfig.server.json

RUN mkdir -p /app/data

EXPOSE 4310
VOLUME ["/app/data"]

CMD ["node", "--max-old-space-size=384", "dist-server/index.js"]
