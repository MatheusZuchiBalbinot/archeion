# syntax=docker/dockerfile:1
# Build from the repository root: docker build -f apps/web/Dockerfile .
# For the local demo only: in production the web is a static site behind CloudFront.

ARG NODE_IMAGE=node:24.22.1-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
RUN corepack enable pnpm

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @archeion/web...

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @archeion/web build

FROM ${NGINX_IMAGE} AS runtime
COPY deploy/demo/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/demo/securityHeaders.conf /etc/nginx/archeion/securityHeaders.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 5173
