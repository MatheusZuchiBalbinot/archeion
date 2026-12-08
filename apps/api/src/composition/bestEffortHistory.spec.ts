import { describe, expect, it, vi } from 'vitest';

import { nodeIdSchema, userIdSchema } from '@archeion/shared';

import type { FailureLog } from '../application/shared/failureLog';
import type { NodeEventLog } from '../application/shared/nodeEventLog';
import { bestEffortHistory } from './bestEffortHistory';

const EVENT = {
	kind: 'created',
	ownerId: userIdSchema.parse('01900000-0000-7000-8000-000000000001'),
	nodeId: nodeIdSchema.parse('01900000-0000-7000-8000-000000000002'),
	name: 'Fotos',
} as const;

describe('bestEffortHistory', () => {
	it('tells a history line it could not write instead of failing the change already made', async () => {
		const failure = new Error('database gone');
		const events: NodeEventLog = {
			record: () => Promise.reject(failure),
			recordAll: () => Promise.reject(failure),
			recordAccess: () => Promise.reject(failure),
			listForNode: () => Promise.resolve([]),
			deleteOlderThan: () => Promise.resolve(0),
		};
		const warn = vi.fn<FailureLog['warn']>();
		const log: FailureLog = { warn };
		const history = bestEffortHistory(events, log);

		await expect(history.record(EVENT)).resolves.toBeUndefined();
		expect(warn).toHaveBeenCalledWith({ err: failure, kind: 'created', nodeId: EVENT.nodeId }, 'could not record an item event');
		await expect(history.recordAll([EVENT, { ...EVENT, kind: 'renamed' }, EVENT])).resolves.toBeUndefined();
		expect(warn).toHaveBeenLastCalledWith({ err: failure, kinds: ['created', 'renamed'], count: 3 }, 'could not record the events of many items');
	});
});
