# Archeion

[![Checks](https://github.com/MatheusZuchiBalbinot/archeion/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/MatheusZuchiBalbinot/archeion/actions/workflows/checks.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/MatheusZuchiBalbinot/archeion/badge)](https://scorecard.dev/viewer/?uri=github.com/MatheusZuchiBalbinot/archeion)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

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

## At a glance

- A product with 132 API endpoints, 29 groups of use cases, a background worker and a React app in two languages, two themes and down to 320 px wide.
- About 71,000 lines of TypeScript, and 34,000 more of tests: 1,734 unit and HTTP tests (935 in the API, 742 in the web, 57 in the shared package) and 39 browser tests.
- Postgres as the single source of truth: 33 migrations, full-text search in Portuguese, trigram search for names, and concurrency settled inside the database.
- On AWS with Terraform written by hand (4 stacks, 59 files), deployed by GitHub Actions through OIDC, with backups, alarms and a release that rolls itself back.
- 20 [decision records](docs/adr/) explaining what was chosen and what was weighed against it.
- Every pull request runs lint, types, the whole test suite with coverage floors, the browser tests, Terraform and shell checks, a secret scan and audits, in about two minutes.

## What it does

### The drive

- Folders and files with a sidebar, quick access to the files touched last, list and grid views, sorting by name, size or date, grouping by kind, and a details panel that stays open from page to page.
- Uploads of files and whole folders, by the New menu, by dropping them on the page or by pasting them, straight from the browser to storage. A usage meter shows the same count the API checks each upload against.
- Rename, move by dragging or by keyboard, copy (a folder of up to 1,000 items is copied in the background), star, color a folder, and act on up to 100 selected items at once.
- Notes on any item, and the history of what happened to it.
- Up to 10 versions of each file: download, restore or delete an old one, and compare an old version's text with the current one.
- Text files edited in place, each save keeping the earlier version.
- A new, empty drive offers to start with a sample drive, and a shared demonstration account ("Try it") can be turned on, reset by a schedule.

### Opening files

- Preview of PDF (pages, zoom and search, through pdf.js loaded only when needed), Word in a sandboxed frame, Excel, CSV, Markdown, text and images.
- The preview lives in the address, so Back closes it and a reload opens it again, and the arrows walk through the folder's other files.
- Markdown and text are drawn as React elements, never as HTML from the file: raw HTML is dropped and only `http(s)` and `mailto` links survive.
- Files of a type the app does not know can be kept as download only.

### Finding things

- A command palette (Ctrl+K) reaches any page, any action and any file by name, and single-key shortcuts can be turned off.
- One search, three answers: names that contain the words, names that are close ("Talvez você procure"), and files whose text contains them, with the match highlighted.
- The text comes from a background indexer that reads PDF, Word, Excel and plain text after each upload.
- Filters by place, kind, date and size, and pages for recent, starred and shared items, each with counts by kind.
- Photos grouped by the month they were taken, read from their EXIF data.

### Sharing

- Links to a file with an expiry, an optional limit of openings and an optional password, which can be extended or revoked and show how often they were opened.
- Links to a folder, to browse it and download its files without an account.
- Requests for files: a link through which someone without an account sends files into a folder.
- Collections, which gather files from different folders without moving them, shared as public albums with a cover; a folder can become a collection.
- One page with everything that is public right now.

### Knowing what is there

- Documents: invoices, receipts, payslips and contracts with the kind, date, amount and counterparty a model read from them, with filters, spending per month and a CSV export.
- Storage: what fills the space by kind and by folder, the largest files, likely copies (the same content under two names) and files nobody touched in 180 days, with the trash and old versions counted apart.
- Activity: what happened to the drive, newest first, filtered by kind of event. A file opened through a public link shows up without saying who opened it.
- Changes made in another tab or device show up live.

### Organizing and safety nets

- Rules: a new file whose name has certain words goes straight to a folder ("nota fiscal" ends up in 2026), with a preview of what a rule would match and the option to apply it to files already there.
- Trash with undo from the notice, 30 days before anything is gone, and "Delete forever" asking first with the focus on Cancel.
- Rewind a folder to a moment in the past: the plan is shown first, then a background job moves what was created since to the trash and brings back what was deleted.

### Accounts and security for the person

- Sign-up with email and password, opened only once the address is confirmed by an emailed link; new password and new email the same way.
- The current password asked again before anything that cannot be undone, and changing it ends every other session.
- Open sessions that can be named and ended, showing only when each began and was last used, never an address or a device.
- A security trail with sign-ins, password and email changes, links created and revoked, and permanent deletions.
- Deleting the account erases the person's data and keeps the trail without anything personal.

### AI, when a model is set up

- A summary of a file or a folder, kept until the content changes.
- The fields of invoices and contracts, read through a schema: a doubtful field stays empty instead of becoming a guess.
- An assistant that searches the drive, reads files and answers in a stream, and proposes changes (create a folder or a rule, move, rename, trash) as cards. Nothing it proposes runs until the person confirms it, through the same routes as the pages.
- A daily allowance per person and a daily budget for the whole service, so a bill cannot run away.

### For everyone, on any screen

- Brazilian Portuguese (the reference) and English, chosen before or after signing in.
- Light and dark themes from tokens, with the contrast of every text checked by a test in both (WCAG 2.2 AA).
- From 320 px up without sideways scrolling, a sidebar that becomes a drawer, 44 px targets for a finger, and notices that never cover what a person taps or tabs to.
- Every page checked with axe in the browser tests, and full keyboard use of menus and dialogs.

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

## The backend

`apps/api` is a Fastify app in layers (`interfaces/http` → `application` → `domain` ← `infrastructure`), with Drizzle on Postgres 18, and a worker process for everything that runs in the background. Architecture tests refuse cycles between folders and imports across layers.

### How the code is organized

- 29 groups of use cases in `application` (accounts, uploads, shares, trash, rewind, rules, the assistant and so on), each a function built from the ports it needs. The composition root wires every one explicitly, with no container or decorators ([ADR 007](docs/adr/007-registro-explicito.md)).
- Repositories are interfaces in `application` and Drizzle implementations in `infrastructure` ([ADR 006](docs/adr/006-interfaces-de-repositorio.md)), so a use case is tested against the real database without knowing SQL.
- `packages/shared` holds the Zod schemas, API paths, error codes and limits that both the API and the web use, so a request the web builds is the one the API validates.
- The contract is [`apps/api/openapi.json`](apps/api/openapi.json), generated from the routes' own schemas, and a test fails when it is out of date. Another test lists every route and checks that only the intended few answer without a session.

### Data and Postgres

- Every table that belongs to a person is keyed by owner and id together, so a query cannot reach another person's row by forgetting a filter ([ADR 013](docs/adr/013-posse-por-chave-composta.md)).
- Who reaches an item, and what counts as out of the trash, is written in one place (`access.ts`), and a test refuses that rule anywhere else ([ADR 003](docs/adr/003-acesso-por-predicado-unico.md)). Someone else's item answers 404, never 403 ([ADR 005](docs/adr/005-404-nunca-403.md)).
- Races are settled by the database: quotas and limits are checked in the same statement that reserves them, under the owner's row lock, never read and then written ([ADR 002](docs/adr/002-o-banco-arbitra-a-concorrencia.md)). A test makes nested transactions fail.
- Search in the files' text uses a Portuguese configuration with accents removed before stemming, so "contratos" finds "contrato" and "caucao" finds "caução" ([ADR 015](docs/adr/015-idioma-da-busca.md)); names are matched ignoring accents and case, and close names through trigrams (`pg_trgm`), all on GIN indexes.
- Lists page through opaque cursors, never offsets.
- 33 migrations, run by the release as the role that owns the schema; the API connects as a role that can only read and write rows.

### Files

- The API never touches the bytes. The browser uploads straight to storage with a signed POST into `pending/`; the API then checks the content against the extension (a PDF must start like one) before publishing it to `objects/`. Downloads use a signed URL that lasts a few minutes.
- Storage keys carry no names, and the signer for the browser is separate from the one the worker uses ([ADR 008](docs/adr/008-assinadores-publico-e-interno.md), [ADR 014](docs/adr/014-chaves-no-armazenamento.md)).
- Objects are deleted through a queue after the commit, so a failure never leaves a row pointing at nothing, and uploads abandoned halfway are released.

### Events, queues and the worker

- A use case publishes what happened as domain events in its own transaction. The history of each item comes from those events in that same transaction, and the rest (emails, product metrics) becomes a durable delivery the worker makes with retries ([ADR 019](docs/adr/019-eventos-de-dominio-e-filas.md)). An account email survives a crash of the mail server or of the process.
- Every queue (copies, rewinds, deliveries, objects to delete) takes work the same way: claimed with `SKIP LOCKED`, retried with exponential backoff, and given up on after a ceiling of attempts.
- The worker reads the text of new files (with a deadline per file), runs the copies and rewinds, makes the deliveries, and once a day, under an advisory lock so only one worker does it, empties trash older than 30 days, purges old history and audits that the usage counters match the files.
- It records a heartbeat, and `/api/health` reports the service as degraded when the worker stops beating.
- Live changes reach the browser through Server-Sent Events: Postgres `LISTEN/NOTIFY` feeds a hub in the API, which sends each person the changes to their own drive.

### Security

- A backend for the frontend: the browser only holds an `HttpOnly`, `__Host-`, `SameSite=Strict` session cookie, the session lives in the database, and every request that changes something must come from the app's `Origin` ([ADR 018](docs/adr/018-login-proprio.md)).
- Passwords use Argon2id, common ones are refused, and wrong ones are counted per address, per account and per pair, in the database, so every API process sees the same count.
- Sign-up, a new password and a new email answer the same whether the address has an account. Emailed links are single-use, short-lived, stored as a hash, carry their token in the URL fragment, and act only after a click on their page, so a mail scanner cannot use them up. No link signs anyone in.
- Public links store only the SHA-256 of their token and show it once; behind a password, not even the item's name shows before the right one, and wrong passwords are counted per address and per link ([ADR 004](docs/adr/004-politica-comum-de-link-publico.md), [ADR 016](docs/adr/016-senhas-erradas-por-link.md), [ADR 017](docs/adr/017-token-de-link-na-url.md)).
- Rate limits per route and per key, and load shedding: past what a process can serve in time, it refuses at once instead of letting every request wait in a growing queue, and the heaviest pages take one slot at a time.
- Security headers on every answer, and behind CloudFront the API accepts only requests carrying the origin's secret header.
- The model's words are data: file names and text never become instructions, and what it proposes runs only through the confirmed routes.
- Product events go to the logs without names, search terms or emails, and the owner appears as a hash with a daily salt. Errors in the browser are reported to the API, so they reach the same logs.

## The web app

- `apps/web` is React 19 and Vite, organized by feature (`account`, `drive`, `preview`, `documents`, `assistant` and 15 more) rather than by kind of file ([ADR 010](docs/adr/010-organizacao-por-feature.md)).
- Server state through TanStack Query, with the live events from the API refreshing what changed; local preferences, like the view and the theme, stay in the browser and never become data.
- CSS Modules over design tokens, with a fixed order of style sheets ([ADR 009](docs/adr/009-css-modules-e-a-ordem-das-folhas.md)), and a bundle budget the build checks.
- The preview, with pdf.js and the Word renderer, loads only when a file is opened.
- i18next with Portuguese and English, and a test that both have the same keys.

## Infrastructure and operations

The diagrams above show the pieces; [infra/README.md](infra/README.md) has how each one is built. What stands out:

- Terraform in four stacks (bootstrap, base, edge, compute), written by hand, with remote state in S3 and checks (fmt, validate, tflint) on every pull request.
- No AWS key anywhere: each workflow assumes its own role through GitHub's OIDC. The infra role can only act on resources tagged with the project, under a permissions boundary, and the plan runs with a read-only role.
- The machine is reached through Session Manager, never SSH, and answers only on ports 80 and 443. Its own role stays outside the containers, which get a narrower one (the files' bucket and SES) through a local credentials service.
- Settings and secrets live in Parameter Store as SecureStrings and are read at each release; none is in the repository or in a log.
- A release pulls the image from ECR, migrates the database, switches versions, and rolls back by itself if the new API does not answer its health check.
- Nightly `pg_dump` backups to a bucket with object lock, and a restore test every Sunday that loads the newest dump and compares the row count of every table.
- Daily security updates of the OS, rebooting only when a package needs it.
- CloudWatch logs and alarms (the machine's status checks recover or reboot it), and an email through SNS when an alarm fires or clears, or when a backup or an update fails.
- Two service levels from the API's own request lines (99.5% without a server error, 95% under 500 ms), with alarms when they burn too fast, a CloudWatch dashboard kept in Terraform, a disk alarm fed by the machine every five minutes, and a check from outside AWS every 30 minutes.
- [Runbooks](docs/runbooks/README.md) for every alarm and notice, which each one links to, with the recovery targets (RPO 24 hours, RTO under an hour) and a postmortem template.
- A daily drift check: the Infra plan runs with the read-only role, and an issue opens if the account moved away from the Terraform.

## How it is checked

- Unit and HTTP tests run against the real app, with Postgres and S3-compatible storage started by Testcontainers; each test file works in its own database cloned from a migrated template.
- Coverage floors per package (88% of the API's lines, 86% of the web's), checked on every pull request.
- Browser tests in Playwright run the main flows and check every page with axe, against the WCAG 2.2 AA target.
- Architecture tests refuse cycles between folders and imports across layers; lint refuses functions above a complexity of 15.
- A visual comparison catches changes of style in both themes.
- The CI splits the tests across runners and finishes in about four minutes. Beside it run a secret scan (gitleaks), a dependency audit, a workflow audit (zizmor), Terraform and shell checks (tflint, shellcheck), and a build of the production images, which start from nothing and sign in to a sample drive.
- The Terraform goes through Checkov's policies; every exception carries its reason, in `.checkov.yaml` or next to the resource.
- The API image is scanned with Grype, and a high or critical vulnerability with a fix blocks the pull request.
- Each release image gets a signed build attestation, attached to the release's page as `archeion-api.intoto.jsonl`, and the deploy checks it before the machine runs the image.
- CodeQL's extended security queries run over the TypeScript on every pull request.
- OpenSSF Scorecard grades the repository every week, with the findings in the Security tab.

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

Without pnpm, `docker compose -f deploy/demo/compose.yaml up -d --build --wait` does the same as `pnpm demo:up`. A CI job (Demo stack) starts it from nothing on every pull request and signs in to a sample drive.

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
