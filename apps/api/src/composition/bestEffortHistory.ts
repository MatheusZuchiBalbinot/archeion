import type { NewAccessEvent, NewNodeEvent, NodeEventLog } from '../application/shared/nodeEventLog';

// Where a failure that must not fail the request is told; pino's fits.
export type FailureLog = {
	warn(fields: object, message: string): void;
};

/**
 * The history written after a change has been committed: a line that fails to be written goes to the
 * log instead of failing a request whose change already happened, which a retry would then trip on
 * (a folder made twice is a name conflict, an item trashed twice is not found).
 */
export function bestEffortHistory(events: NodeEventLog, log: FailureLog): NodeEventLog {
	async function record(event: NewNodeEvent): Promise<void> {
		try {
			await events.record(event);
		} catch (error) {
			log.warn({ err: error, kind: event.kind, nodeId: event.nodeId }, 'could not record an item event');
		}
	}

	async function recordAccess(event: NewAccessEvent): Promise<void> {
		try {
			await events.recordAccess(event);
		} catch (error) {
			log.warn({ err: error, kind: event.kind, nodeId: event.nodeId }, 'could not record an item access');
		}
	}

	return { record, recordAccess, listForNode: events.listForNode.bind(events), deleteOlderThan: events.deleteOlderThan.bind(events) };
}
