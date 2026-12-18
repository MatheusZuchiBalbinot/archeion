# Restore the database from a backup

For when the live database is lost or wrong: a broken migration, data deleted by mistake, a damaged disk. Everything written after the dump is lost, so take a dump of the current state first whenever the database still starts.

Practise on a scratch database first: `/opt/archeion/bin/restore.sh <dump>` loads the dump beside the live database and compares the rows, without touching it.

## Steps

[Get a shell](README.md#getting-a-shell-on-the-machine), then:

```sh
cd /opt/archeion
source boot.env

# 1. Keep what is there now, in case the restore makes things worse.
systemctl start archeion-backup

# 2. Choose the dump: the newest is last.
aws s3 ls "s3://$ARCHEION_BACKUPS_BUCKET/" --region "$ARCHEION_REGION"
dump=archeion-2026-12-20T0600Z.dump

# 3. Stop everything that writes, and keep the releases and updates out.
exec 9> /run/archeion-release.lock && flock 9
docker compose stop api worker

# 4. Load the dump over the live database, with its owners and grants.
aws s3 cp "s3://$ARCHEION_BACKUPS_BUCKET/$dump" - --region "$ARCHEION_REGION" \
  | docker compose exec -T postgres pg_restore --username postgres --dbname archeion --clean --if-exists --exit-on-error

# 5. Let go of the lock and put the live release on again: it runs the migrations the dump is missing and starts the
#    API and the worker. The live version is in the release log, or on the releases page.
flock --unlock 9
/opt/archeion/bin/release.sh v0.3.1
```

Then open the site, sign in, and check `/api/health`.

## What does not come back

The files in S3 are not part of the dump. Files uploaded after the dump stay in the bucket with no row pointing at them, and files deleted after it are gone from the drive unless the files bucket still holds their versions. Record both in the postmortem.
