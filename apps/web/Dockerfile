# Build from the repository root: docker build -f apps/web/Dockerfile .
FROM node:26-slim AS build
RUN npm install --global pnpm@12.30.1
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages packages
RUN pnpm install --frozen-lockfile --filter @steam-family/web
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_API_URL
# Without it, browsers would be sent to the development address.
RUN test -n "$NEXT_PUBLIC_API_URL"
RUN pnpm --filter @steam-family/web run build

FROM node:26-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=::
# Node sizes its heap for the 8 GB the host allows, and Railway bills the memory that it then keeps.
ENV NODE_OPTIONS="--max-old-space-size=192 --max-semi-space-size=2" MALLOC_ARENA_MAX=2
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
USER node
CMD ["node", "apps/web/server.js"]
