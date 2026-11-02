import { ACTIVITY_KIND_EVENTS, nodeEventKindSchema, type NodeEventKind } from '@archeion/shared';

import type { NodeEventLog } from '../shared/nodeEventLog';

export type PurgeOldEvents = (now: Date) => Promise<number>;

const DAY_MS = 86_400_000;

// Who opened what matters for a few months; what changed, and what was shared, for a year. Both
// are longer than a folder can be taken back in time, which reads the changes.
export const ACCESS_RETENTION_DAYS = 90;
export const CHANGE_RETENTION_DAYS = 365;
const DELETE_BATCH = 5000;

const ACCESS_KINDS = ACTIVITY_KIND_EVENTS.access;
const OTHER_KINDS: ReadonlyArray<NodeEventKind> = nodeEventKindSchema.options.filter((kind) => !ACCESS_KINDS.includes(kind));

/**
 * Deletes the history past its retention, the openings sooner than the changes, a batch at a time
 * until nothing is left. Returns how many events went.
 */
export function buildPurgeOldEvents(events: NodeEventLog): PurgeOldEvents {
	return async function purgeOldEvents(now: Date): Promise<number> {
		const accessesBefore = new Date(now.getTime() - ACCESS_RETENTION_DAYS * DAY_MS);
		const changesBefore = new Date(now.getTime() - CHANGE_RETENTION_DAYS * DAY_MS);

		return (await deleteAll(ACCESS_KINDS, accessesBefore)) + (await deleteAll(OTHER_KINDS, changesBefore));
	};

	async function deleteAll(kinds: ReadonlyArray<NodeEventKind>, before: Date): Promise<number> {
		let total = 0;
		let deleted = DELETE_BATCH;

		while (deleted === DELETE_BATCH) {
			deleted = await events.deleteOlderThan(kinds, before, DELETE_BATCH);
			total += deleted;
		}

		return total;
	}
}
