import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import { NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { isRootFolder } from '../../domain/nodes/node';
import type { AuditLog } from '../auth/ports';
import type { NodeEventLog } from '../shared/nodeEventLog';
import { recordEndedLinks } from './endedLinks';
import type { TrashRepository } from './trashRepository';

export type MoveToTrashDependencies = {
	readonly trash: TrashRepository;
	readonly events: NodeEventLog;
	readonly auditLog: AuditLog;
};

export type MoveToTrashInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	readonly requestId: string;
};

export type MoveToTrash = (input: MoveToTrashInput) => Promise<TrashBatchId>;

/**
 * Sends a folder or a file, with everything inside it, to the trash. Nothing is deleted: the
 * items still count in the quota until the trash is emptied. Their links end, and each one ended
 * goes to the security trail.
 */
export function buildMoveToTrash({ trash, events, auditLog }: MoveToTrashDependencies): MoveToTrash {
	return async function moveToTrash(input: MoveToTrashInput): Promise<TrashBatchId> {
		const trashed = await trash.runExclusive(input.ownerId, async (transaction) => {
			const node = await transaction.findVisibleNode(input.nodeId);

			if (node === null) {
				throw new NotFoundError('Node not found');
			}

			if (isRootFolder(node)) {
				throw new RootFolderImmutableError('The root folder cannot go to the trash');
			}

			return transaction.trash(node.id);
		});

		// Only the item sent: what was inside it went along, and its own history does not change.
		await events.record({ kind: 'trashed', ownerId: input.ownerId, nodeId: input.nodeId });
		await recordEndedLinks(auditLog, { actorId: input.ownerId, requestId: input.requestId, ended: trashed.endedLinks });

		return trashed.batchId;
	};
}
