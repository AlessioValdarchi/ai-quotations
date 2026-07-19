# ponytail: single-stage image (simple + robust for T0.1). Split into
# deps/build/runtime stages later if image size matters.
FROM node:22-alpine
RUN npm install -g pnpm@10.27.0
WORKDIR /app

# Full context copied (frozen-lockfile needs all workspace manifests present).
# .dockerignore keeps host node_modules/.next out.
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @ai-quotations/web build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["pnpm", "--filter", "@ai-quotations/web", "start"]
