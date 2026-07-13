# syntax=docker/dockerfile:1.6
# Multi-stage build for the Flow NestJS API. Targets linux/arm64 to match the
# a container runtime. The repo is an npm workspaces monorepo,
# so the build context is the repo root and `npm ci -w api` installs from the
# single root package-lock.json.

FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY api/package.json ./api/
COPY web/package.json ./web/
RUN npm ci -w api --include-workspace-root
COPY tsconfig.base.json ./
COPY api ./api
RUN npm run build -w api

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
RUN apk upgrade --no-cache
RUN npm install -g npm@12.0.1 && npm cache clean --force
RUN apk add --no-cache tini && addgroup -S app && adduser -S app -G app
WORKDIR /repo
COPY --from=build --chown=app:app /repo/node_modules ./node_modules
COPY --from=build --chown=app:app /repo/package.json ./package.json
COPY --from=build --chown=app:app /repo/package-lock.json ./package-lock.json
COPY --from=build --chown=app:app /repo/api/package.json ./api/package.json
COPY --from=build --chown=app:app /repo/api/dist ./api/dist
COPY --from=build --chown=app:app /repo/api/src/database ./api/src/database
COPY --from=build --chown=app:app /repo/api/src/config ./api/src/config
USER app
WORKDIR /repo/api
EXPOSE 3001
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "export DATABASE_URL=\"postgres://${DATABASE_USERNAME}:${DATABASE_PASSWORD}@${DATABASE_HOST}:${DATABASE_PORT:-5432}/${DATABASE_NAME}\" && npm run migration:run:prod && node dist/main.js"]
