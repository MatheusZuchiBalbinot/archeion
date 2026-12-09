import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { connect, type AddressInfo, type Socket } from 'node:net';
import type { FastifyRequest, LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	errorResponseSchema,
	meResponseSchema,
	MS_PER_SECOND,
	nodeIdSchema,
	userIdSchema,
} from '@archeion/shared';

import { buildListNotifications } from '../../application/notifications/listNotifications';
import { systemClock } from '../../application/shared/clock';
import { createDatabase, MAX_POOL_CONNECTIONS } from '../../infrastructure/database/database';
import { createNotificationReads } from '../../infrastructure/database/drizzleNotificationReads';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { TEST_ORIGIN } from '../../test/testConstants';
import { REQUEST_TIMEOUT_MS } from './app';
import { DRIVE_WIDE_READS, DRIVE_WIDE_READS_PER_OWNER, MAX_REQUESTS_IN_FLIGHT } from './loadShedding';

const DRIVE_WIDE_PATH = '/test/drive-wide';
const QUICK_DRIVE_WIDE_PATH = '/test/drive-wide-quick';
const SLOW_PATH = '/test/slow';
const QUICK_PATH = '/test/quick';
const DRIVE_WIDE_TAKEN = DRIVE_WIDE_READS.running + DRIVE_WIDE_READS.waiting;
const OWNER_DRIVE_WIDE_TAKEN = DRIVE_WIDE_READS_PER_OWNER.running + DRIVE_WIDE_READS_PER_OWNER.waiting;
// Who a test request reads as: the routes below stand in for the session scope.
const OWNER_HEADER = 'x-test-owner';
// The body each slow client promises and never finishes sending.
const PROMISED_BODY_BYTES = 1000;
// How late past its deadline the server may close a slow request: it looks at its connections once
// a second.
const CLOSE_MARGIN_MS = 3000;
// What one API process answers per second at its limit, measured with the production mix on one
// CPU, and how long the last request it takes may wait behind the others before its turn.
const MEASURED_REQUESTS_PER_SECOND = 420;
const MAX_QUEUE_WAIT_MS = 150;

describe('load shedding', () => {
	let testApp: TestApp;
	let openGate: () => void;
	let gate: Promise<void>;

	beforeEach(async () => {
		testApp = await buildTestApp();
		({ promise: gate, resolve: openGate } = Promise.withResolvers<void>());
		const driveWideOptions = { config: { isDriveWide: true }, preHandler: actAsOwner };

		testApp.app.get(DRIVE_WIDE_PATH, driveWideOptions, waitForGate);
		testApp.app.get(QUICK_DRIVE_WIDE_PATH, driveWideOptions, async () => ({ ok: true }));
		testApp.app.get(SLOW_PATH, waitForGate);
		testApp.app.get(QUICK_PATH, async () => ({ ok: true }));

		async function waitForGate(): Promise<{ ok: boolean }> {
			await gate;

			return { ok: true };
		}
	});

	afterEach(async () => {
		openGate();
		await testApp.close();
	});

	function readDriveWide(
		ownerId: string = randomUUID(),
		url: string = DRIVE_WIDE_PATH,
	): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'GET', url, headers: { [OWNER_HEADER]: ownerId } });
	}

	// A burst of drive-wide reads waits its turn up to a point; past it, the server says it is busy
	// at once instead of holding the pool from every other route.
	it('refuses a drive-wide read past the running and waiting slots with server_busy', async () => {
		const burst = Array.from({ length: DRIVE_WIDE_TAKEN + 1 }, () => readDriveWide());
		// Every read that took a slot waits at the gate, so the first answer is the one refused.
		const first = await Promise.race(burst);

		expect(first.statusCode).toBe(503);
		expect(errorResponseSchema.parse(first.json()).error.code).toBe('server_busy');
		expect(first.headers['retry-after']).toBe('1');

		openGate();

		const statuses = (await Promise.all(burst)).map((response) => response.statusCode);

		expect(statuses.filter((status) => status === 200)).toHaveLength(DRIVE_WIDE_TAKEN);
	});

	it('gives the slots back, so reads after a burst run again', async () => {
		openGate();
		await Promise.all(Array.from({ length: DRIVE_WIDE_TAKEN }, () => readDriveWide()));

		const later = await readDriveWide();

		expect(later.statusCode).toBe(200);
	});

	// One person's burst of searches and details cannot take the slots every other person reads by.
	it('holds one owner to a slot of their own, so another owner still reads during their burst', async () => {
		const owner = randomUUID();
		const burst = Array.from({ length: DRIVE_WIDE_TAKEN + 1 }, () => readDriveWide(owner));
		const first = await Promise.race(burst);

		expect(first.statusCode).toBe(503);

		const other = readDriveWide(randomUUID(), QUICK_DRIVE_WIDE_PATH);

		openGate();

		const statuses = (await Promise.all(burst)).map((response) => response.statusCode);

		expect((await other).statusCode).toBe(200);
		expect(statuses.filter((status) => status === 200)).toHaveLength(OWNER_DRIVE_WIDE_TAKEN);
	});

	// The storage page and the assistant's notices ask their queries all at once. With every
	// drive-wide slot running and the notices read beside them, a plain read still finds a connection
	// instead of waiting for the pool and failing as busy.
	it('fits the drive-wide reads at their limit, the notices and one more read in the pool', async () => {
		const cookie = await testApp.signIn('ana@example.com');
		const me = await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie } });
		const ownerId = meResponseSchema.parse(me.json()).id;
		const views = createNotificationReads(createDatabase(testApp.database.pool));
		const listNotifications = buildListNotifications({ views, clock: systemClock });
		const storagePeak = await peakConnectionsOf(testApp, () =>
			testApp.app.inject({ method: 'GET', url: API_PATHS.storageInsights, headers: { cookie } }),
		);
		const { peak: notificationsPeak } = await peakConnectionsDuring(testApp, () => listNotifications({ ownerId }));
		const plainRead = 1;

		expect(DRIVE_WIDE_READS.running * storagePeak + notificationsPeak + plainRead).toBeLessThanOrEqual(
			MAX_POOL_CONNECTIONS,
		);
	});

	// Past the limit the process answers at once, and the health check still tells the truth.
	it('refuses requests past the limit in flight with server_busy, and still answers the health check', async () => {
		const held = Array.from({ length: MAX_REQUESTS_IN_FLIGHT }, () =>
			testApp.app.inject({ method: 'GET', url: SLOW_PATH }),
		);
		const extra = testApp.app.inject({ method: 'GET', url: SLOW_PATH });
		const first = await Promise.race([...held, extra]);
		const health = await testApp.app.inject({ method: 'GET', url: API_PATHS.health });

		expect(first.statusCode).toBe(503);
		expect(errorResponseSchema.parse(first.json()).error.code).toBe('server_busy');
		expect(health.statusCode).toBe(200);

		openGate();
		await Promise.all([...held, extra]);
	});

	// Past what the process clears in a short wait, a request is better refused at once (the client
	// tries again) than taken and answered in half a second, like every other one behind it.
	it('takes no more requests in flight than the process clears in a short wait', () => {
		const queueWaitMs = (MAX_REQUESTS_IN_FLIGHT / MEASURED_REQUESTS_PER_SECOND) * MS_PER_SECOND;

		expect(queueWaitMs).toBeLessThanOrEqual(MAX_QUEUE_WAIT_MS);
	});

	// A client that sends the headers and then the body a byte at a time is not working the server:
	// it holds no slot meant for the requests the process is running.
	it('counts a request in flight only once its body arrived', async () => {
		const arrived = countArrivals(testApp, API_PATHS.clientErrors);
		const port = await listenOnFreePort(testApp);
		const slowClients = await Promise.all(Array.from({ length: MAX_REQUESTS_IN_FLIGHT }, () => openSlowBody(port)));

		await arrived.until(MAX_REQUESTS_IN_FLIGHT);

		const response = await testApp.app.inject({ method: 'GET', url: QUICK_PATH });

		slowClients.forEach((socket) => socket.destroy());

		expect(response.statusCode).toBe(200);
	});

	it(
		'closes a request whose body does not arrive in time',
		{ timeout: REQUEST_TIMEOUT_MS + CLOSE_MARGIN_MS * 2 },
		async () => {
			const port = await listenOnFreePort(testApp);
			const startedAt = Date.now();
			const socket = await openSlowBody(port);

			await once(socket, 'close');

			expect(Date.now() - startedAt).toBeLessThan(REQUEST_TIMEOUT_MS + CLOSE_MARGIN_MS);
		},
	);
});

type Arrivals = { readonly until: (count: number) => Promise<void> };

// The most connections the request held from the pool at once.
async function peakConnectionsOf(testApp: TestApp, send: () => Promise<LightMyRequestResponse>): Promise<number> {
	const { peak, result } = await peakConnectionsDuring(testApp, send);

	expect(result.statusCode).toBe(200);

	return peak;
}

async function peakConnectionsDuring<T>(
	testApp: TestApp,
	work: () => Promise<T>,
): Promise<{ readonly peak: number; readonly result: T }> {
	const { pool } = testApp.database;
	let held = 0;
	let peak = 0;

	function onAcquire(): void {
		held++;
		peak = Math.max(peak, held);
	}

	function onRelease(): void {
		held--;
	}

	pool.on('acquire', onAcquire);
	pool.on('release', onRelease);

	const result = await work();

	pool.off('acquire', onAcquire);
	pool.off('release', onRelease);

	return { peak, result };
}

// Fills the request's person from a header, as the session scope would from the cookie.
async function actAsOwner(request: FastifyRequest): Promise<void> {
	const id = userIdSchema.parse(request.headers[OWNER_HEADER]);

	request.currentUser = { id, email: `${id}@example.com`, rootFolderId: nodeIdSchema.parse(randomUUID()) };
}

// Resolves once the server has read the headers of that many requests to the path.
function countArrivals(testApp: TestApp, path: string): Arrivals {
	let count = 0;
	let waiting: { readonly count: number; readonly resolve: () => void } | null = null;

	testApp.app.addHook('onRequest', async (request) => {
		if (request.url !== path) {
			return;
		}

		count++;

		if (waiting !== null && count >= waiting.count) {
			waiting.resolve();
		}
	});

	async function until(target: number): Promise<void> {
		if (count >= target) {
			return;
		}

		const { promise, resolve } = Promise.withResolvers<void>();

		waiting = { count: target, resolve };
		await promise;
	}

	return { until };
}

async function listenOnFreePort(testApp: TestApp): Promise<number> {
	await testApp.app.listen({ port: 0, host: '127.0.0.1' });

	const address: AddressInfo | string | null = testApp.app.server.address();

	if (address === null || typeof address === 'string') {
		throw new Error('The test server listens on no TCP port');
	}

	return address.port;
}

// Sends the whole head of a request and one byte of the body it promised, then nothing more.
async function openSlowBody(port: number): Promise<Socket> {
	const socket = connect(port, '127.0.0.1');

	// The server ending the connection is what the tests wait for, not a failure.
	socket.on('error', () => undefined);
	// Reads what the server answers, or the socket never gets to `close`.
	socket.resume();

	const head = [
		`POST ${API_PATHS.clientErrors} HTTP/1.1`,
		'host: 127.0.0.1',
		`origin: ${TEST_ORIGIN}`,
		'content-type: application/json',
		`content-length: ${String(PROMISED_BODY_BYTES)}`,
	].join('\r\n');

	await once(socket, 'connect');
	socket.write(`${head}\r\n\r\n{`);

	return socket;
}
