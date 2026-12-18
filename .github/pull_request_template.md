## What changes

## Why

## How it was checked

- [ ] `pnpm lint`, `pnpm typecheck` and `pnpm test` pass locally
- [ ] New behaviour has tests, or the reason it has none is written above
- [ ] Screens checked in light and dark, pt-BR and English, if the web app changed

## Infra and release

- [ ] No secret, key, account id or personal data in the diff, the logs or the screenshots
- [ ] Infra changes: the plan in the Infra run was read before approving the apply
- [ ] Migrations run forward on the current data, and the previous release still works with them
- [ ] A changed decision has a new or updated ADR in `docs/adr`

## Rollback

<!-- What to do if this goes wrong in production: revert and deploy, restore, or nothing because it is only docs. -->
