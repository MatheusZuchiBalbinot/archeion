import type pg from 'pg';

import type { FailureLog } from '../../application/shared/failureLog';

export type ChannelListenerInput = {
	readonly pool: pg.Pool;
	readonly channel: string;
	readonly onNotification: (payload: string) => void;
	// Each time it starts listening, the first time and after each drop.
	readonly onListening: () => void;
	readonly failureLog: FailureLog;
	// How long after losing its connection it opens another.
	readonly relistenDelayMs: number;
};

export type ChannelListener = {
	// Stops listening and gives the connection up.
	readonly close: () => void;
};

/**
 * Keeps one connection of the pool listening on a channel, and opens another when the database drops
 * it (a restart, a failover). What was said while none listened is lost: whoever listens also looks
 * on their own.
 */
export function listenToChannel(input: ChannelListenerInput): ChannelListener {
	const { pool, channel, onNotification, onListening, failureLog, relistenDelayMs } = input;
	let client: pg.PoolClient | null = null;
	let retryTimer: NodeJS.Timeout | null = null;
	let isClosed = false;

	void connect();

	async function connect(): Promise<void> {
		retryTimer = null;

		try {
			await listenOn(await pool.connect());
		} catch (error) {
			retryLater(error);
		}
	}

	async function listenOn(connected: pg.PoolClient): Promise<void> {
		// Without a listener, Node treats a dropped connection's error as fatal.
		connected.on('error', (error) => drop(connected, error));
		connected.on('notification', handleNotification);

		try {
			await connected.query(`listen ${connected.escapeIdentifier(channel)}`);
		} catch (error) {
			connected.release(true);

			throw error;
		}

		// Closed while it connected: the connection is never kept.
		if (isClosed) {
			connected.release(true);

			return;
		}

		client = connected;
		onListening();
	}

	function handleNotification(message: pg.Notification): void {
		if (message.channel !== channel) {
			return;
		}

		onNotification(message.payload ?? '');
	}

	function drop(connected: pg.PoolClient, error: Error): void {
		if (client !== connected) {
			return;
		}

		client = null;
		connected.release(true);
		retryLater(error);
	}

	function retryLater(error: unknown): void {
		if (isClosed) {
			return;
		}

		failureLog.warn({ err: error, channel }, 'lost the database listener; listening again shortly');
		retryTimer = setTimeout(() => void connect(), relistenDelayMs);
	}

	// Destroyed, never back in the pool: a connection still listening would hand the next query's caller
	// the channel's notifications.
	function close(): void {
		isClosed = true;

		if (retryTimer !== null) {
			clearTimeout(retryTimer);
		}

		client?.release(true);
		client = null;
	}

	return { close };
}
