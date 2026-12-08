import { FILE_ACCESS_KIND, fileCategoryOf, type FileAccessKind, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import { ACCESS_QUIET_MS, type NodeEventLog } from '../shared/nodeEventLog';
import type { ProductEvents } from '../shared/productEvents';

export type RecordFileAccessDependencies = {
	readonly nodes: NodeRepository;
	readonly history: NodeEventLog;
	readonly productEvents: ProductEvents;
};

export type RecordFileAccessInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly kind: FileAccessKind;
};

export type RecordFileAccess = (input: RecordFileAccessInput) => Promise<void>;

/**
 * Notes that the owner viewed or downloaded one of their files. The API never sees the bytes go
 * (the browser takes them from storage by a signed link), so the page says so itself.
 */
export function buildRecordFileAccess({ nodes, history, productEvents }: RecordFileAccessDependencies): RecordFileAccess {
	return async function recordFileAccess(input: RecordFileAccessInput): Promise<void> {
		const file = await nodes.findOwnedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found');
		}

		await history.recordAccess({ kind: input.kind, ownerId: input.ownerId, nodeId: file.id, quietMs: ACCESS_QUIET_MS });

		if (input.kind === FILE_ACCESS_KIND.viewed) {
			productEvents.record({ name: 'file_previewed', ownerId: input.ownerId, category: fileCategoryOf(file.name) });
		}
	};
}
