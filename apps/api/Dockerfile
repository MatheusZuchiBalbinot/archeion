# syntax=docker/dockerfile:1
# Build from the repository root: docker build -f apps/api/Dockerfile .

# Pinned by digest: a tag can be moved to a different image, a digest cannot.
ARG NODE_IMAGE=node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
RUN corepack enable pnpm

# Manifests first, so the dependency layer is reused while only source changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @archeion/api...

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @archeion/api build \
	&& pnpm --filter @archeion/api deploy --prod /prod/api

FROM ${NODE_IMAGE} AS runtime
# The distribution's security fixes since the base image was built, and no package manager: the API installs nothing
# while it runs, and the copies of npm, Corepack and Yarn the base image ships bring their own vulnerable packages.
RUN apt-get update \
	&& apt-get upgrade --yes --no-install-recommends \
	&& rm -rf /var/lib/apt/lists/* \
	&& rm -rf /usr/local/lib/node_modules /opt/yarn-* \
	&& rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production \
	HOST=0.0.0.0 \
	PORT=3000
WORKDIR /app

COPY --from=build --chown=node:node /prod/api/package.json ./
COPY --from=build --chown=node:node /prod/api/node_modules ./node_modules
COPY --from=build --chown=node:node /prod/api/dist ./dist
# Read at run time by dist/migrate.mjs (`node dist/migrate.mjs`, as the migrator role).
COPY --from=build --chown=node:node /prod/api/drizzle ./drizzle

# Last, so a new version only rebuilds this layer.
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

USER node
EXPOSE 3000
CMD ["node", "dist/main.mjs"]
