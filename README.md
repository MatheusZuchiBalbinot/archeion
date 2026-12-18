# Archeion

A personal file drive, built to learn AWS: folders, uploads straight from the browser to storage, downloads through signed URLs, a trash, expiring share links, public albums, and an assistant that proposes changes the person confirms.

It runs on AWS, in `us-east-2`: one EC2 machine with the API, the worker and Postgres behind Caddy, the files in S3 and the account emails through SES, all of it built with Terraform and deployed by GitHub Actions without a stored AWS key. Locally the same app runs with stand-ins for those services ([Running locally](#running-locally)). What is done and what is left is in the [roadmap](#roadmap-the-aws-part).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/drive-dark.png">
  <img alt="My files: quick access to recent files above the list of folders and files, with the sidebar on the left" src="docs/screenshots/drive-light.png">
</picture>

|                                                                                                                               |                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ![The details panel of a rental contract, with its facts and a summary](docs/screenshots/details-light.png)                   | ![A PDF open in the preview, with page navigation and search](docs/screenshots/preview-light.png)                  |
| Details and summary of a file                                                                                                 | Preview of PDF, Word, Excel, CSV, Markdown and images                                                              |
| ![Documents: invoices, receipts and contracts with their amount, date and counterparty](docs/screenshots/documents-light.png) | ![Storage: what the space is made of, the largest files and the likely copies](docs/screenshots/storage-light.png) |
| Documents, with the fields read from them                                                                                     | Where the space goes                                                                                               |
| ![Photos grouped by the month they were taken](docs/screenshots/photos-light.png)                                             | ![Rewinding a folder to a moment in the past](docs/screenshots/rewind-light.png)                                   |
| Photos, by the date they were taken                                                                                           | Rewind a folder to a past moment                                                                                   |

**[See every screen, with what it shows and why it works that way →](showcase/README.md)**

The screenshots come from `pnpm readme:screenshots` (and the showcase's from `pnpm showcase:screenshots`), on the sample drives that `pnpm dev` writes. Every name and document in them is made up.

## What it does

- **Files and folders:** upload files and whole folders (or paste them), rename, move by dragging or by keyboard, star, color folders, keep up to 10 versions of a file, and edit text files in place.
- **Finding things:** search by name and by the words inside files (PDF, Word, Excel, text), recent files, photos by the date they were taken, and a history of what happened to each item.
- **Sharing:** links to a file with an expiry, a password and an access limit; links for someone without an account to send files into a folder; collections shared as public albums, a folder included.
- **Accounts:** sign up with an email and a password, confirmed by a link sent to the address; a new password or a new email the same way, and the password typed again before anything that cannot be undone.
- **Safety nets:** a trash with undo and a 30-day retention, rewinding a folder to a past moment, and a security trail with the open sessions.
- **AI, when a model is set up:** a summary of a file or folder, the amount, date and counterparty of invoices and contracts, and an assistant that searches the drive and proposes changes as cards. Nothing it proposes runs until the person confirms it, and every call counts against a daily allowance.

## Architecture

How a request and a file go through AWS ([infra](infra/README.md) has how each piece is built). Locally, Mailpit plays SES and RustFS plays S3, behind the same interfaces.

```mermaid
flowchart LR
    U[Browser]
    subgraph AWS["AWS us-east-2"]
        subgraph EC2["EC2, one Graviton machine"]
            CADDY["Caddy<br/>HTTPS, the site, security headers"] -->|"/api/*"| API[Fastify API]
            API --> PG[("Postgres<br/>on a disk of its own")]
            WORKER["Worker<br/>indexer, clean-ups, emails"] --> PG
        end
        FILES[("S3: files<br/>pending/ and objects/")]
        WEB[("S3: the built site")]
        SES[SES: account emails]
    end
    CLAUDE["Claude API<br/>(optional)"]
    U -->|"pages and /api"| CADDY
    U -->|"upload, signed POST<br/>download, signed URL"| FILES
    API -->|"checks and publishes"| FILES
    WEB -->|"copied at each release"| CADDY
    WORKER --> SES
    API -->|"summaries, document fields, assistant"| CLAUDE
```

What the machine does on its own, and who hears about it:

```mermaid
flowchart LR
    PARAMS["Parameter Store<br/>settings and secrets"] -->|"read at each release"| M
    subgraph M["The EC2 machine"]
        CONTAINERS["Containers<br/>API, worker, Caddy, Postgres"]
        BACKUP[Nightly backup]
        UPDATES["Security updates<br/>reboot only when needed"]
    end
    BACKUP -->|pg_dump| BACKUPS[("S3: backups<br/>object lock")]
    CONTAINERS -->|"logs, the machine's status checks"| CW["CloudWatch<br/>logs and alarms"]
    CW -->|"an alarm fires or clears:<br/>recover or reboot, and tell"| SNS["SNS: archeion-alarms"]
    BACKUP -->|"failed"| SNS
    UPDATES -->|"failed"| SNS
    SNS --> MAIL[Email]
```

No container reaches the machine's own AWS role: the API and the worker get a narrower one, for the files' bucket and SES only, and the machine answers on ports 80 and 443 alone. CloudFront is parked until AWS verifies the account: then it goes in front of Caddy (phase 4) and serves the downloads (phase 8).

How a change gets there:

```mermaid
flowchart LR
    PR[Pull request] --> CI["CI<br/>lint, types, tests, browser tests,<br/>Terraform and script checks, audits"]
    CI -->|"merge to main"| INFRA["Infra workflow<br/>plan, one approval, apply"]
    INFRA -->|Terraform| STACKS["base, edge and compute stacks"]
    INFRA -->|"machine files, in place"| UPDATE["Session Manager<br/>archeion-machine-update"]
    TAG["v* tag"] --> DEPLOY[Deploy workflow]
    DEPLOY -->|"API image"| ECR[(ECR)]
    DEPLOY -->|"site"| WEBS[("S3: the built site")]
    DEPLOY -->|"release"| RELEASE["Session Manager<br/>archeion-release"]
    UPDATE --> M[The EC2 machine]
    RELEASE --> M
```

Every workflow assumes its role through GitHub's OIDC, each role may do only its own part, and the release on the machine migrates the database and rolls back if the new API does not answer its health check.

The repository is a pnpm workspace:

- `apps/api`: Fastify in layers (`interfaces/http` → `application` → `domain` ← `infrastructure`), with Drizzle on Postgres. A worker process runs the content indexer and the clean-ups.
- `apps/web`: React 19 and Vite, organized by feature, with CSS Modules and TanStack Query.
- `packages/shared`: the Zod schemas, API paths, error codes and limits both sides use.

## Decisions, and why

- **The API never touches the bytes.** The browser uploads straight to storage with a signed POST, into `pending/`; the API then checks the content against the extension (a PDF must start like one) before publishing it to `objects/`. Downloads use a signed URL that lasts a few minutes.
- **A backend for the frontend.** The browser only holds an `HttpOnly`, `__Host-` session cookie, and the session lives in the database. Changing requests check `Origin`.
- **Accounts that give nothing away.** Sign-up, a new password and a new email answer the same whether the address has an account. Passwords use Argon2id; wrong ones are counted per address, per account and per pair, in the database. An account opens only once its address is confirmed, and the emailed links are single-use, short-lived, kept as a hash, and carry their token in the URL fragment. No link signs anyone in.
- **One place decides access.** Who reaches an item, and what counts as out of the trash, is written once (`access.ts`), and a test refuses that rule written anywhere else. Someone else's item answers 404, never 403.
- **Public links keep no secret.** Only the SHA-256 of a link's token is stored, and it is shown once. Passwords use Argon2id, and wrong ones are counted per IP and per link, in the database, so every API instance sees the same count. Behind a password, not even the file's or the folder's name shows before the right one.
- **The database arbitrates races.** Quotas and limits are checked in the same statement that reserves them, under the owner's row lock, never read and then written.
- **Deleting is deliberate.** "Move to trash" can be undone; "Delete forever" asks first. Storage objects go through a deletion queue after the commit, so a failure never leaves a row pointing at nothing. Deleting the account erases the person's data and keeps the security trail without anything personal.
- **The model's words are data.** What the model reads (file names and text) never becomes instructions, and what it proposes runs only through the same confirmed routes as the pages.
- **Measuring without watching.** Product events go to the logs without names, search terms or emails, and the owner appears as a hash with a daily salt.

The reasoning behind each of these, with what was weighed against it, is in the [decision records](docs/adr/) (in Portuguese). The API's contract is [`apps/api/openapi.json`](apps/api/openapi.json), generated from the routes' own schemas and checked by a test.

## How it is checked

- Unit and HTTP tests run against the real app, with Postgres and S3-compatible storage started by Testcontainers.
- Browser tests in Playwright run the main flows and check every page with axe; the target is WCAG 2.2 AA.
- Architecture tests refuse cycles between folders and imports across layers; lint refuses functions above a complexity of 15.
- A visual comparison catches changes of style, in both themes.

## Roadmap: the AWS part

Each phase ends with something working, and the AWS code (Terraform, IAM policies, the OIDC workflows) is written by hand to learn it:

- [x] 0. Account, budget alerts and this repository with green CI
- [x] 1. A first deploy by hand on EC2
- [x] 2. The same with Terraform and Session Manager
- [x] 3. Images in ECR, deployed by GitHub Actions through OIDC
- [ ] 4. CloudFront in front of the app and the API (parked until the account is verified; Caddy serves HTTPS meanwhile)
- [x] 5. Logs and alarms in CloudWatch, with their notices by email
- [x] 6. Account emails through SES, and Postgres backed up (SES is still in its sandbox: it waits for a domain of the project's own)
- [x] 7. Uploads straight to S3
- [ ] 8. Downloads through CloudFront with signed URLs (parked with phase 4)
- [x] 9. Public pages with no Referer leaking a token

## Running locally

You need Docker and [pnpm](https://pnpm.io) (the version in `package.json`, for example through `corepack enable pnpm`). pnpm downloads the Node.js version the project uses.

```sh
pnpm install
pnpm dev
```

`pnpm dev` does everything: it starts Postgres, Mailpit (which catches the emails) and RustFS (as S3) in Docker, runs the migrations, prepares the bucket, makes the local accounts and writes the sample drives the first time, then runs the API, the worker and the web with live reload. The app opens at <http://localhost:5173>. Sign in as `ana@example.com` or `bruno@example.com`, both with the password `archeion-local`, or create an account: the confirmation email lands in Mailpit, at <http://localhost:8025>.

There is no `.env` to copy: the API reads `apps/api/.env.example`, whose values match the containers. Anything of your own goes in `apps/api/.env`, which overrides it and stays out of git. The assistant, the summaries and document reading need `ANTHROPIC_API_KEY` there; without it the app leaves out whatever would call the model. The sample drives carry what the model would have read from some of their files (the fields of eight documents and a few summaries), so the Documents page and the summaries show something without a key. These are fixed sample answers, not live readings.

| Command            | What it does                                                                         |
| ------------------ | ------------------------------------------------------------------------------------ |
| `pnpm dev`         | The containers, the setup and the app, as above                                      |
| `pnpm dev:apps`    | Only the API, the worker and the web, with the containers already up                 |
| `pnpm local:reset` | Erases the local data and starts the containers from nothing, sample drives included |
| `pnpm local:down`  | Stops the containers, keeping the data                                               |

### Before shipping: the production images

`pnpm demo:reset` runs the app as production does, on this machine: the API and the worker from the production image and the built web behind nginx, which passes `/api` on as the real setup does. It uses the same containers and settings as development, writes the same sample drives, and keeps its data apart from development's. It is the way to try a version before tagging a release. It takes the development ports, so it stops the development containers first, and `pnpm dev` stops it back.

| Command           | What it does                              |
| ----------------- | ----------------------------------------- |
| `pnpm demo:reset` | Builds the images and starts from nothing |
| `pnpm demo:up`    | Builds and starts again, keeping the data |
| `pnpm demo:down`  | Stops it                                  |

Without pnpm, `docker compose -f deploy/demo/compose.yaml up -d --build --wait` does the same as `pnpm demo:up`. A CI job (Demo stack) starts it from nothing on every change to the app and signs in to a sample drive.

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

`pnpm test:e2e` runs the main flows (sign-in, folders, keyboard use of the dialogs, upload and download, share links, trash and restore) in Chromium with Playwright, and checks each page with axe. They run against the local containers, so run `pnpm dev` once first (or `docker compose up -d` and `pnpm local:setup`); Playwright starts `pnpm dev:apps` when the app isn't already running. Install the browser once:

```sh
pnpm --filter @archeion/web exec playwright install --with-deps chromium
```

`--with-deps` installs the system libraries Chromium needs through apt, and asks for root. On a bare Ubuntu or WSL, the headless browser only needs `libnss3` and `libasound2t64` (`sudo apt install -y libnss3 libasound2t64`); `pnpm --filter @archeion/web exec playwright install-deps --dry-run chromium` lists everything Playwright suggests. Without root access, extract them from their packages (`apt-get download` and `dpkg -x`) into a folder of your own and point `LD_LIBRARY_PATH` at it. Set `E2E_EXTERNAL_SERVER=1` when the app is served by something other than `pnpm dev:apps` on this machine.
