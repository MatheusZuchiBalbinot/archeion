# The site does not answer from outside

**Notice:** a failed run of the `Uptime` workflow, emailed by GitHub. Every 30 minutes it loads the page and `/api/health` from outside AWS, as a visitor does, and either did not answer.

1. Open the site yourself. If it loads, the failure was on the way there (GitHub's runner, the network); the next run settles it.
2. If it does not:
   - **The page does not load at all:** Caddy or the machine. Look at the machine in EC2 and the alarms in CloudWatch, then [The machine does not boot](machine-does-not-boot.md).
   - **The page loads but `/api/health` fails or answers 503:** the API or the database. See [server errors](archeion-api-errors.md).
   - **A certificate error:** Caddy could not renew Let's Encrypt's six-day certificate. `docker compose logs caddy` on the machine says why; port 80 has to stay open for the challenge.
