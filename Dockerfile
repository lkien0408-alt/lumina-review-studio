FROM node:22-bookworm-slim

ENV PORT=4310 \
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
  && pip3 install --no-cache-dir --break-system-packages -U "yt-dlp[default,curl-cffi]" edge-tts gTTS \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --include=dev; else npm install --include=dev; fi

COPY . .
RUN ./node_modules/.bin/vite build && ./node_modules/.bin/tsc -p tsconfig.server.json \
  && npm prune --omit=dev

ENV NODE_ENV=production

RUN mkdir -p /app/data

EXPOSE 4310
VOLUME ["/app/data"]

CMD ["node", "--max-old-space-size=384", "dist-server/index.js"]
