# Roll back a release

A release that fails its health check rolls itself back. This page is for one that passed the check but is wrong: a broken page, a bug in a flow, a slow endpoint.

## Before rolling back

Migrations only run forward. The previous release has to work with the newest schema, which the pull request checklist asks for. If the bad release dropped or renamed something the previous one reads, fix forward instead.

## The usual way: revert and release

The web bucket only holds the newest site, and the Deploy workflow only runs on a new tag, so the full rollback is a new patch release:

1. `git revert` the bad change on `main` through a pull request.
2. Publish the next patch version, for example `v0.3.2` after `v0.3.1`. The Deploy workflow ships the image and the site together, and checks them.

## The quick way: the API alone

When only the API is wrong and a visitor is affected now, put the previous API back while the revert goes through. From a terminal with an admin profile, with the version before the bad one from the [releases page](https://github.com/MatheusZuchiBalbinot/archeion/releases):

```sh
aws ssm send-command \
  --document-name archeion-release \
  --targets Key=tag:Name,Values=archeion-api \
  --parameters version=v0.3.0 \
  --comment "roll back to v0.3.0"
```

Or from a [shell on the machine](README.md#getting-a-shell-on-the-machine): `/opt/archeion/bin/release.sh v0.3.0`.

`/api/health` then answers with the old version. The site stays the newest one from the web bucket, so this only helps when the site still works with the older API.
