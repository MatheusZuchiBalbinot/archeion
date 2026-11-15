import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { ServerBusyError } from '../../domain/errors';

declare module 'fastify' {
	interface FastifyContextConfig {
		// A read that goes through the owner's whole drive (the storage page, a folder's details, the
		// searches by content or by a close name): it runs only a few at a time, see DRIVE_WIDE_READS.
		readonly isDriveWide?: boolean;
		// Answered even when the process sheds load: the health check must say how things are, and
		// its 503 has a body of its own.
		readonly isNeverShed?: boolean;
	}
}

type SlotLimit = { readonly running: number; readonly waiting: number };

type Slots = {
	readonly take: () => Promise<void>;
	readonly give: () => void;
};

// Past this many requests at once the process is behind: refusing the next ones at once keeps the
// ones it took fast, instead of every request waiting behind a queue that only grows. One process
// clears ~420 requests a second at its limit, so the last one taken waits ~150 ms for its turn;
// the measured mix needs a few at a time at its peak.
export const MAX_REQUESTS_IN_FLIGHT = 60;
// One opening of the storage page takes 7 of the pool's 10 connections and most of a database CPU
// for ~100 ms: a few at a time leave the pool to every other route, and a short queue absorbs a burst.
const DRIVE_WIDE_READS: SlotLimit = { running: 2, waiting: 8 };

/**
 * Refuses work the process cannot take in time, with `server_busy` (503 and Retry-After) instead of
 * a queue without end: every request past MAX_REQUESTS_IN_FLIGHT, and the drive-wide reads past
 * their own few slots. Per process, like the rate limits.
 */
export function registerLoadShedding(app: FastifyInstance): void {
	let inFlight = 0;
	const driveWideSlots = createSlots(DRIVE_WIDE_READS);

	// Once the body arrived: a client sending it slowly is not work the process is doing, and must
	// not hold the slots of the requests it is.
	app.addHook('preValidation', shedPastLimit);
	// After the rate limits, which also run as a preHandler: a request they refuse takes no slot.
	app.addHook('preHandler', holdDriveWideSlot);

	async function shedPastLimit(request: FastifyRequest, reply: FastifyReply): Promise<void> {
		if (request.routeOptions.config.isNeverShed === true) {
			return;
		}

		if (inFlight >= MAX_REQUESTS_IN_FLIGHT) {
			throw new ServerBusyError('Too many requests in flight');
		}

		inFlight++;
		// `close` comes once whether the response went out or the client gave up first.
		reply.raw.once('close', () => {
			inFlight--;
		});
	}

	async function holdDriveWideSlot(request: FastifyRequest, reply: FastifyReply): Promise<void> {
		if (request.routeOptions.config.isDriveWide !== true) {
			return;
		}

		await driveWideSlots.take();
		reply.raw.once('close', driveWideSlots.give);
	}
}

function createSlots(limit: SlotLimit): Slots {
	let running = 0;
	const queue: Array<() => void> = [];

	async function take(): Promise<void> {
		if (running < limit.running) {
			running++;

			return;
		}

		if (queue.length >= limit.waiting) {
			throw new ServerBusyError('Too many drive-wide reads at once');
		}

		// The slot passes straight from the one that gives it to the next in line.
		await new Promise<void>((resolve) => {
			queue.push(resolve);
		});
	}

	function give(): void {
		const next = queue.shift();

		if (next !== undefined) {
			next();

			return;
		}

		running--;
	}

	return { take, give };
}
