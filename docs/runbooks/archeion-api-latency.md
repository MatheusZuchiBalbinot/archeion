# The API is slow

**Alarm:** `archeion-api-latency`. For 15 minutes, the slowest 5% of the API's requests took more than 500 ms. Too few requests in a period do not count.

## Find out why

1. The `archeion` dashboard: whether the CPU is at 100% or the CPU credits ran out. The machine is a burstable `t4g.small` in standard mode, so without credits it slows down to its baseline instead of costing more.
2. The slow routes, in CloudWatch Logs Insights on `/archeion/api`:

   ```
   filter msg = 'request metrics'
   | stats pct(duration_ms, 95) as p95, count(*) as requests by route, method
   | sort p95 desc
   ```

3. The usual causes:
   - **Out of CPU credits:** something kept the CPU busy (a large copy, the worker indexing many files). It recovers as credits come back; if it keeps happening, the machine type in `infra/compute/constants.tf` is too small.
   - **A slow query** on a route whose data grew: the query above names the route. Postgres cancels a statement past its timeout (`apps/api/src/infrastructure/database/database.ts`), which then shows as a server error instead.
   - **Load shedding** answering 503 under pressure shows as errors, not latency: see [server errors](archeion-api-errors.md).
