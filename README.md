# Archeion

A small file drive built to learn AWS: folders, uploads straight from the browser to S3, downloads through CloudFront with signed URLs, a trash, and expiring share links. The plan, in Portuguese, is in [PLAN.md](PLAN.md).

## Running locally

You need [pnpm](https://pnpm.io) (the version in `package.json`, for example through `corepack enable pnpm`) and Docker. pnpm downloads the Node.js version the project uses.

```sh
pnpm install
docker compose up -d                       # Postgres, Dex as the OpenID Connect provider, RustFS as S3
cp apps/api/.env.example apps/api/.env
pnpm local:setup                           # migrations, and the local bucket
pnpm dev
```

The web app opens at http://localhost:5173 and forwards `/api` to the API on port 3000. Sign in as `ana@example.com` or `bruno@example.com`, both with the password `password` (see `deploy/local/dex.yaml`).

## Checks

The API tests start their own Postgres container, so they need Docker too.

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```
