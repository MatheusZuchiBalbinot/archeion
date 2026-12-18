# The API answers with server errors

**Alarm:** `archeion-api-errors`. Over the last hour, more than 7.2% of the API's requests ended in a 5xx, with at least 20 requests. The target is 99.5% without a server error; at this rate the month's error budget is gone in about two days.

## Find out why

1. Open the `archeion` dashboard in CloudWatch: when it started, and whether latency or the CPU moved with it.
2. In CloudWatch Logs Insights, on the `/archeion/api` log group, the routes that fail:

   ```
   filter msg = 'request metrics' and server_errors = 1
   | stats count(*) by route, method
   | sort count(*) desc
   ```

   And the errors themselves: `filter level >= 50 | fields @timestamp, msg, err.message | sort @timestamp desc | limit 50`.

3. The usual causes:
   - **A release just went out:** compare with the time on the releases page. [Roll back](roll-back-a-release.md) if it started then.
   - **Postgres is down or full:** `/api/health` answers 503 when the database does not answer. See [The machine stopped answering](archeion-api-instance-check.md) and [A disk is filling up](archeion-api-disk.md).
   - **S3 or SES failing:** the errors name the AWS call; check [AWS Health](https://health.aws.amazon.com/health/home).

Once fixed, the alarm clears after an hour with a normal rate, and the notice says so.
