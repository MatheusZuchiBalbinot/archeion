import type { FastifyInstance, FastifyReply, FastifyRequest, RouteOptions } from 'fastify';

import type { UserId } from '@archeion/shared';

import { ServerBusyError } from '../../domain/errors';
import { getCurrentUser } from './session';

declare module 'fastify' {
	interface FastifyContextConfig {
		// A read that goes through the owner's whole drive (the storage page, a folder's details, the
		// searches by content or by a close name): it runs only a few at a time, see DRIVE_WIDE_READS.
		// Only inside a session scope: the slots are shared out by owner.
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
	readonly isIdle: () => boolean;
};

type OwnerSlots = {
	readonly take: (ownerId: UserId) => Promise<void>;
	readonly give: (ownerId: UserId) => void;
};

// Past this many requests at once the process is behind: refusing the next ones at once keeps the
// ones it took fast, instead of every request waiting behind a queue that only grows. One process
// clears ~420 requests a second at its limit, so the last one taken waits ~150 ms for its turn;
// the measured mix needs a few at a time at its peak.
export const MAX_REQUESTS_IN_FLIGHT = 60;
// One opening of the storage page asks its queries all at once, about half the pool, and takes most
// of a database CPU for ~100 ms: one at a time leaves the pool to every other route (the
// assistant's notices ask as many at once), and a short queue absorbs a burst.
export const DRIVE_WIDE_READS: SlotLimit = { running: 1, waiting: 8 };
// One owner's reads go one at a time, so a burst of one person (a script, a tab refreshing) takes a
// single slot above and never the queue of everyone else. The search page asks two at once, and the
// details follow the selection: a few may wait their turn.
export const DRIVE_WIDE_READS_PER_OWNER: SlotLimit = { running: 1, waiting: 3 };

/**
 * Refuses work the process cannot take in time, with `server_busy` (503 and Retry-After) instead of
 * a queue without end: every request past MAX_REQUESTS_IN_FLIGHT, and the drive-wide reads past
 * their own few slots. Per process, like the rate limits.
 */
export function registerLoadShedding(app: FastifyInstance): void {
	let inFlight = 0;
	const driveWideSlots = createSlots(DRIVE_WIDE_READS);
	const ownerSlots = createOwnerSlots(DRIVE_WIDE_READS_PER_OWNER);

	// Once the body arrived: a client sending it slowly is not work the process is doing, and must
	// not hold the slots of the requests it is.
	app.addHook('preValidation', shedPastLimit);
	app.addHook('onRoute', addDriveWideHold);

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

	// On the route itself, whose hooks run after the scope's: the session tells whose read it is, and
	// a request the rate limit (also on the route, added before) refuses takes no slot.
	function addDriveWideHold(routeOptions: RouteOptions): void {
		if (routeOptions.config?.isDriveWide !== true) {
			return;
		}

		const preHandler = routeOptions.preHandler ?? [];

		routeOptions.preHandler = [preHandler, holdDriveWideSlot].flat();
	}

	async function holdDriveWideSlot(request: FastifyRequest, reply: FastifyReply): Promise<void> {
		const { id: ownerId } = getCurrentUser(request);
		const releases: Array<() => void> = [];
		let isClosed = false;

		// `close` comes once whether the response went out or the client gave up, in the queue too:
		// what was taken by then goes back, and what comes after goes back at once.
		reply.raw.once('close', () => {
			isClosed = true;
			releases.splice(0).forEach((release) => release());
		});

		function keepUntilClose(release: () => void): void {
			if (isClosed) {
				release();

				return;
			}

			releases.push(release);
		}

		await ownerSlots.take(ownerId);
		keepUntilClose(() => ownerSlots.give(ownerId));
		await driveWideSlots.take();
		keepUntilClose(driveWideSlots.give);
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

	return { take, give, isIdle: () => running === 0 };
}

// Slots per owner, kept only while the owner has a read running or waiting.
function createOwnerSlots(limit: SlotLimit): OwnerSlots {
	const byOwner = new Map<UserId, Slots>();

	async function take(ownerId: UserId): Promise<void> {
		const slots = byOwner.get(ownerId) ?? createSlots(limit);

		byOwner.set(ownerId, slots);
		await slots.take();
	}

	function give(ownerId: UserId): void {
		const slots = byOwner.get(ownerId);

		if (slots === undefined) {
			return;
		}

		slots.give();

		if (slots.isIdle()) {
			byOwner.delete(ownerId);
		}
	}

	return { take, give };
}
