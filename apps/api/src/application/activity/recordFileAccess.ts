import type { FileAccessKind, NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { NodeEventLog } from '../shared/nodeEventLog';
import { categoryOf, type ProductEvents } from '../shared/productEvents';

export type RecordFileAccessDependencies = {
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
	readonly productEvents: ProductEvents;
};

export type RecordFileAccessInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly kind: FileAccessKind;
};

export type RecordFileAccess = (input: RecordFileAccessInput) => Promise<void>;

// Opening a file again within this time writes no new line: a history of every glance tells nothing.
export const ACCESS_QUIET_MS = 30 * 60 * 1000;

/**
 * Notes that the owner viewed or downloaded one of their files. The API never sees the bytes go
 * (the browser takes them from storage by a signed link), so the page says so itself.
 */
export function buildRecordFileAccess({ nodes, events, productEvents }: RecordFileAccessDependencies): RecordFileAccess {
	return async function recordFileAccess(input: RecordFileAccessInput): Promise<void> {
		const file = await nodes.findOwnedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found');
		}

		await events.recordAccess({ kind: input.kind, ownerId: input.ownerId, nodeId: file.id, quietMs: ACCESS_QUIET_MS });

		if (input.kind === 'viewed') {
			productEvents.record({ name: 'file_previewed', ownerId: input.ownerId, category: categoryOf(file.name) });
		}
	};
}
