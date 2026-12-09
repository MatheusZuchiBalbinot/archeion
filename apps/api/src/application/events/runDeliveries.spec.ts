import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { userIdSchema, type UserId } from '@archeion/shared';

import { buildRepositories, type Repositories } from '../../composition/repositories';
import { MAX_DELIVERY_ATTEMPTS, QUEUE_RECLAIM_AFTER_SECONDS, QUEUE_RETRY } from '../../constants/archeion';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import type { DomainEvent } from '../shared/domainEvents';
import type { ClaimedDelivery, DeliveryQueue } from './deliveryQueue';
import { buildRunDeliveries, type EventHandler, type RunDeliveries } from './runDeliveries';

const SMTP_DOWN = 'smtp down';
// The seconds between the test's clock and the database's, taken as the same moment.
const CLOCK_SLACK_SECONDS = 5;

type DeliveryRow = {
	readonly attempts: number;
	readonly waitSeconds: number;
	readonly isDead: boolean;
	readonly lastError: string | null;
};

describe('runDeliveries', () => {
	let testApp: TestApp;
	let ownerId: UserId;
	let repositories: Repositories;
	let handled: Array<string>;
	let isFailing: boolean;

	beforeEach(async () => {
		testApp = await buildTestApp();

		const ana = await createApiActions(testApp).signInPerson('ana@example.com');

		ownerId = userIdSchema.parse(ana.id);
		repositories = buildRepositories(createDatabase(testApp.database.pool));
		handled = [];
		isFailing = false;
	});

	afterEach(async () => {
		await testApp.close();
	});

	function recordingHandler(consumer: string): EventHandler {
		return (event: DomainEvent) => {
			if (isFailing) {
				return Promise.reject(new Error(SMTP_DOWN));
			}

			handled.push(`${consumer}:${event.type}`);

			return Promise.resolve();
		};
	}

	function build(): RunDeliveries {
		const handlers = {
			account_email: recordingHandler('account_email'),
			product_metrics: recordingHandler('product_metrics'),
		};

		return buildRunDeliveries({ deliveries: repositories.deliveries, handlers });
	}

	async function publish(event: DomainEvent): Promise<void> {
		await repositories.transact(ownerId, ({ events }) => events.publish(event));
	}

	async function passwordChanged(): Promise<void> {
		await publish({ type: 'password_changed', ownerId, language: 'en' });
	}

	async function readDelivery(): Promise<DeliveryRow> {
		const result = await testApp.database.pool.query<DeliveryRow>(
			`select attempts, extract(epoch from available_at - now())::float8 as "waitSeconds", dead_at is not null as "isDead", last_error as "lastError" from event_deliveries`,
		);
		const [row] = result.rows;

		if (row === undefined) {
			throw new Error('Expected one delivery');
		}

		return row;
	}

	async function readClaim(): Promise<{
		readonly attempts: number;
		readonly isClaimed: boolean;
		readonly lastError: string | null;
	}> {
		const result = await testApp.database.pool.query<{
			attempts: number;
			isClaimed: boolean;
			lastError: string | null;
		}>(`select attempts, claimed_at is not null as "isClaimed", last_error as "lastError" from event_deliveries`);

		return result.rows[0] ?? { attempts: 0, isClaimed: false, lastError: null };
	}

	// A runner that takes the given claim, as a worker holding it would.
	function runnerOf(claim: ClaimedDelivery): RunDeliveries {
		const handlers = {
			account_email: recordingHandler('account_email'),
			product_metrics: recordingHandler('product_metrics'),
		};
		const deliveries: DeliveryQueue = { ...repositories.deliveries, claimNext: () => Promise.resolve(claim) };

		return buildRunDeliveries({ deliveries, handlers });
	}

	async function makeDue(): Promise<void> {
		await testApp.database.pool.query('update event_deliveries set available_at = now()');
	}

	async function reclaimEvery(): Promise<void> {
		await testApp.database.pool.query('update event_deliveries set claimed_at = now() - make_interval(secs => $1)', [
			QUEUE_RECLAIM_AFTER_SECONDS * 2,
		]);
	}

	it('hands each event to the consumers that hear it, once, and then finds none due', async () => {
		const runDeliveries = build();

		await passwordChanged();
		await publish({ type: 'items_deleted', ownerId, count: 1 });

		expect(await runDeliveries()).toEqual({ status: 'done', consumer: 'account_email' });
		expect(await runDeliveries()).toEqual({ status: 'idle' });
		expect(handled).toEqual(['account_email:password_changed']);
	});

	it('tries a failed delivery again later, waiting twice as long after each failure', async () => {
		const runDeliveries = build();

		isFailing = true;
		await passwordChanged();

		expect(await runDeliveries()).toMatchObject({ status: 'failed', isSetAside: false });
		expect(await readDelivery()).toMatchObject({ attempts: 1, isDead: false, lastError: `Error: ${SMTP_DOWN}` });
		expect((await readDelivery()).waitSeconds).toBeCloseTo(QUEUE_RETRY.baseDelaySeconds, -1);
		expect(await runDeliveries()).toEqual({ status: 'idle' });

		await makeDue();
		await runDeliveries();

		expect((await readDelivery()).waitSeconds).toBeGreaterThan(QUEUE_RETRY.baseDelaySeconds * 2 - CLOCK_SLACK_SECONDS);

		isFailing = false;
		await makeDue();

		expect(await runDeliveries()).toEqual({ status: 'done', consumer: 'account_email' });
		expect(handled).toEqual(['account_email:password_changed']);
	});

	it('sets a delivery aside past its tries, and never takes it again', async () => {
		const runDeliveries = build();

		isFailing = true;
		await passwordChanged();
		await testApp.database.pool.query('update event_deliveries set attempts = $1', [MAX_DELIVERY_ATTEMPTS - 1]);

		expect(await runDeliveries()).toMatchObject({ status: 'failed', isSetAside: true });

		await makeDue();

		expect(await runDeliveries()).toEqual({ status: 'idle' });
		expect(await readDelivery()).toMatchObject({ attempts: MAX_DELIVERY_ATTEMPTS, isDead: true });
	});

	it('sets aside without handing it over a delivery whose worker stopped each time it took it', async () => {
		const runDeliveries = build();

		await passwordChanged();
		await testApp.database.pool.query('update event_deliveries set attempts = $1', [MAX_DELIVERY_ATTEMPTS]);
		await repositories.deliveries.claimNext(QUEUE_RECLAIM_AFTER_SECONDS);
		await reclaimEvery();

		expect(await runDeliveries()).toMatchObject({ status: 'failed', isSetAside: true });
		expect(handled).toEqual([]);
		expect(await readDelivery()).toMatchObject({ isDead: true });
	});

	it('takes again a delivery claimed by a worker that stopped, once the claim is old', async () => {
		const runDeliveries = build();

		await passwordChanged();
		await repositories.deliveries.claimNext(QUEUE_RECLAIM_AFTER_SECONDS);

		expect(await runDeliveries()).toEqual({ status: 'idle' });

		await reclaimEvery();

		expect(await runDeliveries()).toEqual({ status: 'done', consumer: 'account_email' });
	});

	it('leaves a delivery to the worker that took it again when a claim that expired fails it', async () => {
		await passwordChanged();

		const expired = await repositories.deliveries.claimNext(QUEUE_RECLAIM_AFTER_SECONDS);

		await reclaimEvery();

		const current = await repositories.deliveries.claimNext(QUEUE_RECLAIM_AFTER_SECONDS);

		if (expired === null || current === null) {
			throw new Error('Expected both claims');
		}

		isFailing = true;
		await runnerOf(expired)();

		expect(await readClaim()).toEqual({ attempts: 2, isClaimed: true, lastError: null });

		isFailing = false;

		expect(await runnerOf(current)()).toEqual({ status: 'done', consumer: 'account_email' });
	});

	it('sets aside an event it cannot read, and hands over the next one', async () => {
		const runDeliveries = build();

		await passwordChanged();
		await testApp.database.pool.query(`update domain_events set payload = '{}'`);
		await passwordChanged();

		expect(await runDeliveries()).toEqual({ status: 'done', consumer: 'account_email' });

		const dead = await testApp.database.pool.query<{ last_error: string }>(
			'select last_error from event_deliveries where dead_at is not null',
		);

		expect(dead.rows).toEqual([{ last_error: expect.stringContaining('Unreadable event') }]);
	});
});
