# Archeion

A small file drive built to learn AWS: folders, uploads straight from the browser to S3, downloads through CloudFront with signed URLs, a trash, and expiring share links.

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

`pnpm local:seed` fills those two drives with sample files. It also writes what the model would have read from some of them (the fields of eight documents and a few summaries), so the Documents page and the summaries show something without a model. These are fixed sample answers, not live readings.

The assistant, the summaries and document reading need `ANTHROPIC_API_KEY` in `apps/api/.env`. Without it the API still starts, and the web leaves out whatever would call the model.

## Checks

The API tests start their own Postgres container, so they need Docker too.

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

## Browser tests

`pnpm test:e2e` runs the main flows (sign-in, folders, keyboard use of the dialogs, upload and download, share links, trash and restore) in Chromium with Playwright, and checks each page with axe. They run against the local stack, so start it as in [Running locally](#running-locally) first; Playwright starts `pnpm dev` when it isn't already running. Install the browser once:

```sh
pnpm --filter @archeion/web exec playwright install --with-deps chromium
```

Without root access, `--with-deps` can't install the system libraries Chromium needs. Extract them from their packages (`apt-get download` and `dpkg -x`) into a folder of your own and point `LD_LIBRARY_PATH` at it. Set `E2E_EXTERNAL_SERVER=1` when the app is served by something other than `pnpm dev` on this machine.
