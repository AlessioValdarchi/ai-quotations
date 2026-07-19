# ponytail: single-stage, run TS directly via tsx (no compile step needed for
# T0.1). Add a tsc build + prune devDeps later if image size matters.
FROM node:22-alpine
RUN npm install -g pnpm@10.27.0
WORKDIR /app

COPY . .
RUN pnpm install --frozen-lockfile

ENV NODE_ENV=production
WORKDIR /app/apps/worker
EXPOSE 3001
CMD ["pnpm", "start"]
