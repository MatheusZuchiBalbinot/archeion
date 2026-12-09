import type { FastifyInstance, FastifyReply, FastifyRequest, RouteOptions } from 'fastify';

import type { UserId } from '@archeion/shared';

import { ServerBusyError } from '../../domain/errors';
import { getCurrentUser } from './session';

declare module 'fastify' {
	interface FastifyContextConfig {
		// Runs only a few at a time (DRIVE_WIDE_READS), shared out by owner: only inside a session scope.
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

// Past this the process is behind: refusing at once keeps the requests it took fast, instead of every one waiting
// behind a queue that only grows. One process clears ~420 requests a second at its limit, so the last one taken waits
// ~150 ms.
export const MAX_REQUESTS_IN_FLIGHT = 60;
// One opening of the storage page asks about half the pool at once and takes most of a database CPU for ~100 ms: one at
// a time leaves the pool to every other route, and a short queue absorbs a burst.
export const DRIVE_WIDE_READS: SlotLimit = { running: 1, waiting: 8 };
// A burst of one person (a script, a tab refreshing) takes a single slot above and never the queue of everyone else.
// The search page asks two at once and the details follow the selection, so a few may wait.
export const DRIVE_WIDE_READS_PER_OWNER: SlotLimit = { running: 1, waiting: 3 };

/** `server_busy` (503 and Retry-After) instead of a queue without end. Per process, like the rate limits. */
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

	// On the route itself, whose hooks run after the scope's: the session says whose read it is, and a request the
	// route's rate limit refuses takes no slot.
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

		// Once, whether the response went out or the client gave up, in the queue too: what was taken by then goes back.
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

// Kept only while the owner has a read running or waiting.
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
