# Archeion

A small file drive built to learn AWS: folders, uploads straight from the browser to S3, downloads through CloudFront with signed URLs, a trash, and expiring share links. The plan, in Portuguese, is in [PLAN.md](PLAN.md).

## Running locally

You need [pnpm](https://pnpm.io) (the version in `package.json`, for example through `corepack enable pnpm`). pnpm downloads the Node.js version the project uses.

```sh
pnpm install
pnpm dev
```

The web app opens at http://localhost:5173 and forwards `/api` to the API on port 3000.

## Checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```
