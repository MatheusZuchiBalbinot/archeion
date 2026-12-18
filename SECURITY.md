# Security

## Reporting a vulnerability

Report it privately through [GitHub's private vulnerability reporting](https://github.com/MatheusZuchiBalbinot/archeion/security/advisories/new), never in a public issue or pull request.

Include what you found, how to reproduce it, and what someone could do with it. You get an answer within 3 days, and a fix or a plan within 14 days for anything confirmed.

## In scope

- The code in this repository: the API, the worker, the web app and the scripts.
- The infrastructure it describes: the Terraform in `infra/`, the machine files in `deploy/` and the workflows in `.github/`.
- The running instance, as long as you only use accounts you created yourself.

## Out of scope

- Denial of service and load tests against the running instance.
- Reading, changing or deleting data from an account that is not yours. Stop and report as soon as you can see someone else's data.
- Social engineering, and attacks on GitHub, AWS or other providers themselves.
- Findings from automated scanners without a way to exploit them.

## What is already in place

How sessions, isolation between accounts, share links, uploads and the cloud permissions are built is described in the [README](README.md#security) and in the [architecture decisions](docs/adr).
