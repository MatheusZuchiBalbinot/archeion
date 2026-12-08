import { and, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { MS_PER_SECOND, NODE_EVENT_KIND, type NodeEventKind, type NodeId, type UserId } from '@archeion/shared';

import type { NewAccessEvent, NewNodeEvent, NodeEvent, NodeEventLog } from '../../application/shared/nodeEventLog';
import { notTrashed, ownedBy } from './access';
import type { Database, Executor } from './database';
import { toNodeId } from './rowMapping';
import { nodeEvents, nodes } from './schema';

// The folder an item was moved to, read with its current name, and left out once in the trash.
const destination = alias(nodes, 'destination');
const isDestination = and(eq(destination.id, nodeEvents.folderId), notTrashed(destination.deletedAt));
const eventColumns = {
	kind: nodeEvents.kind,
	at: nodeEvents.createdAt,
	name: nodeEvents.name,
	rewoundTo: nodeEvents.rewoundTo,
	folderId: destination.id,
	folderName: destination.name,
	folderIsRoot: sql<boolean>`${destination.parentId} is null`,
};

type EventRow = {
	readonly kind: NodeEventKind;
	readonly at: Date;
	readonly name: string | null;
	readonly rewoundTo: Date | null;
	readonly folderId: string | null;
	readonly folderName: string | null;
	readonly folderIsRoot: boolean;
};

/**
 * One line of history, also inside a transaction that commits it with the change it tells of.
 */
export async function insertNodeEvent(executor: Executor, event: NewNodeEvent): Promise<void> {
	await executor.insert(nodeEvents).values(eventRowOf(event));
}

export function createNodeEventLog(database: Database): NodeEventLog {
	return { record, recordAll, recordAccess, listForNode, deleteOlderThan };

	function record(event: NewNodeEvent): Promise<void> {
		return insertNodeEvent(database, event);
	}

	// A list of values is fine here: a change to many items takes at most MAX_BULK_ITEMS of them,
	// with an overwritten one each, far from the protocol's limit of parameters.
	async function recordAll(events: ReadonlyArray<NewNodeEvent>): Promise<void> {
		if (events.length === 0) {
			return;
		}

		await database.insert(nodeEvents).values(events.map(eventRowOf));
	}

	// One statement alone lets two calls at once both see no recent line and both write one: the
	// lock per file and kind makes the second wait, and its statement then sees the first's line.
	// The casts name the types a select list's parameters do not take from the columns they go to.
	// The window is measured by the database clock, the one that wrote created_at.
	async function recordAccess(event: NewAccessEvent): Promise<void> {
		const quietSince = sql`now() - make_interval(secs => ${event.quietMs / MS_PER_SECOND})`;

		await database.transaction(async (transaction) => {
			const recent = transaction
				.select({ id: nodeEvents.id })
				.from(nodeEvents)
				.where(and(eq(nodeEvents.nodeId, event.nodeId), eq(nodeEvents.kind, event.kind), gt(nodeEvents.createdAt, quietSince)));

			await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${event.nodeId}:${event.kind}`}, 0))`);
			await transaction.execute(sql`
				insert into ${nodeEvents} (owner_id, node_id, kind)
				select ${event.ownerId}::uuid, ${event.nodeId}::uuid, ${event.kind}::node_event_kind
				where not exists (${recent})
			`);
		});
	}

	async function listForNode(ownerId: UserId, nodeId: NodeId, limit: number): Promise<ReadonlyArray<NodeEvent>> {
		const rows = await database
			.select(eventColumns)
			.from(nodeEvents)
			.leftJoin(destination, isDestination)
			.where(and(ownedBy(ownerId, nodeEvents.ownerId), eq(nodeEvents.nodeId, nodeId)))
			.orderBy(desc(nodeEvents.createdAt), desc(nodeEvents.id))
			.limit(limit);

		return rows.map(toNodeEvent);
	}

	// A batch at a time, so a long-unpurged table does not hold one huge delete.
	async function deleteOlderThan(kinds: ReadonlyArray<NodeEventKind>, before: Date, limit: number): Promise<number> {
		const batch = database
			.select({ id: nodeEvents.id })
			.from(nodeEvents)
			.where(and(inArray(nodeEvents.kind, [...kinds]), lt(nodeEvents.createdAt, before)))
			.limit(limit);
		const deleted = await database.delete(nodeEvents).where(inArray(nodeEvents.id, batch)).returning({ id: nodeEvents.id });

		return deleted.length;
	}
}

function toNodeEvent(row: EventRow): NodeEvent {
	const { folderId, folderName } = row;
	const folder = folderId === null || folderName === null ? null : { id: toNodeId(folderId), name: folderName, isRoot: row.folderIsRoot };

	return { kind: row.kind, at: row.at, name: row.name, rewoundTo: row.rewoundTo, folder };
}

function eventRowOf(event: NewNodeEvent): typeof nodeEvents.$inferInsert {
	const name =
		event.kind === NODE_EVENT_KIND.created || event.kind === NODE_EVENT_KIND.renamed || event.kind === NODE_EVENT_KIND.received ? event.name : null;
	const folderId = event.kind === NODE_EVENT_KIND.moved ? event.folderId : null;
	const rewoundTo = event.kind === NODE_EVENT_KIND.rewound ? event.rewoundTo : null;

	return { ownerId: event.ownerId, nodeId: event.nodeId, kind: event.kind, name, folderId, rewoundTo };
}
