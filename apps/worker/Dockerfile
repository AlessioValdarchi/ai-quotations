# onnxruntime-node (embeddings T3.1) usa binari glibc: NON gira su alpine/musl (gcompat non basta,
# manca __vsnprintf_chk). Base Debian (glibc) + Chromium di sistema per Puppeteer (PDF preventivo).
FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      chromium fonts-freefont-ttf ca-certificates wget \
    && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_DOWNLOAD=1 \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=1 \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
# onnxruntime-node scarica di default i provider GPU/CUDA (~400MB, inutili): solo CPU.
ENV npm_config_onnxruntime_node_install_cuda=skip \
    ONNXRUNTIME_NODE_INSTALL_CUDA=skip

RUN npm install -g pnpm@10.27.0
WORKDIR /app

COPY . .
RUN pnpm install --frozen-lockfile

ENV NODE_ENV=production
WORKDIR /app/apps/worker
EXPOSE 3001
CMD ["pnpm", "start"]
