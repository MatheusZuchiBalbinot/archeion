import type pg from 'pg';

// Runs the work unless another process runs it right now; answers whether it ran.
export type RunAlone = (work: () => Promise<void>) => Promise<boolean>;

/**
 * One holder at a time across every process on the database, by a session-level advisory lock on a
 * connection of its own: it ends with the work, or with the connection if the process dies.
 */
export function createRunAlone(pool: pg.Pool, lockKey: number): RunAlone {
	return async function runAlone(work: () => Promise<void>): Promise<boolean> {
		const client = await pool.connect();

		try {
			const claim = await client.query<{ claimed: boolean }>('select pg_try_advisory_lock($1) as claimed', [lockKey]);

			if (claim.rows[0]?.claimed !== true) {
				return false;
			}

			try {
				await work();

				return true;
			} finally {
				await client.query('select pg_advisory_unlock($1)', [lockKey]);
			}
		} finally {
			client.release();
		}
	};
}
