import { and, desc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { NodeId, UserId } from '@archeion/shared';

import type { NewNodeEvent, NodeEvent, NodeEventLog } from '../../application/activity/nodeEventLog';
import type { Database } from './database';
import { toNodeId } from './rowMapping';
import { nodeEvents, nodes } from './schema';

const destination = alias(nodes, 'destination');

export function createNodeEventLog(database: Database): NodeEventLog {
	return { record, listForNode };

	async function record(event: NewNodeEvent): Promise<void> {
		const name = event.kind === 'created' || event.kind === 'renamed' ? event.name : null;
		const folderId = event.kind === 'moved' ? event.folderId : null;

		await database.insert(nodeEvents).values({ ownerId: event.ownerId, nodeId: event.nodeId, kind: event.kind, name, folderId });
	}

	async function listForNode(ownerId: UserId, nodeId: NodeId, limit: number): Promise<ReadonlyArray<NodeEvent>> {
		const rows = await database
			.select({
				kind: nodeEvents.kind,
				at: nodeEvents.createdAt,
				name: nodeEvents.name,
				folderId: destination.id,
				folderName: destination.name,
				folderIsRoot: sql<boolean>`${destination.parentId} is null`,
			})
			.from(nodeEvents)
			.leftJoin(destination, eq(destination.id, nodeEvents.folderId))
			.where(and(eq(nodeEvents.ownerId, ownerId), eq(nodeEvents.nodeId, nodeId)))
			.orderBy(desc(nodeEvents.createdAt), desc(nodeEvents.id))
			.limit(limit);

		return rows.map((row) => ({
			kind: row.kind,
			at: row.at,
			name: row.name,
			folder:
				row.folderId === null || row.folderName === null ? null : { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderIsRoot },
		}));
	}
}
