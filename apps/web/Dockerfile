# ponytail: single-stage image (simple + robust for T0.1). Split into
# deps/build/runtime stages later if image size matters.
FROM node:22-alpine

# Puppeteer (PDF preventivo per invio + rigenerazione bozza) su alpine: Chromium di sistema.
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont
ENV PUPPETEER_SKIP_DOWNLOAD=1 \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=1 \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# onnxruntime-node scarica di default anche i provider GPU/CUDA (~400MB, inutili in container):
# l'estrazione manda in OOM Docker/WSL. Solo CPU.
ENV npm_config_onnxruntime_node_install_cuda=skip \
    ONNXRUNTIME_NODE_INSTALL_CUDA=skip

RUN npm install -g pnpm@10.27.0
WORKDIR /app

# Full context copied (frozen-lockfile needs all workspace manifests present).
# .dockerignore keeps host node_modules/.next out.
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @ai-quotations/web build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["pnpm", "--filter", "@ai-quotations/web", "start"]
