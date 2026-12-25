# One image serves the API, the worker and the migrations. Only the start command differs.
# Build from the repository root: docker build -f apps/backend/Dockerfile .
FROM node:26-slim AS build
RUN npm install --global pnpm@12.30.1
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
COPY packages packages
RUN pnpm install --frozen-lockfile --filter @steam-family/backend
COPY apps/backend apps/backend
RUN pnpm --filter @steam-family/backend run build
RUN pnpm --filter @steam-family/backend deploy --prod --legacy /app

FROM node:26-slim
ENV NODE_ENV=production
# Node sizes its heap for the 8 GB the host allows, and Railway bills the memory that it then keeps.
ENV NODE_OPTIONS="--max-old-space-size=128 --max-semi-space-size=2" MALLOC_ARENA_MAX=2
WORKDIR /app
COPY --from=build /app ./
USER node
CMD ["node", "dist/main.js"]
