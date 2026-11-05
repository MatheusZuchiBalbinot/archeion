import type { NodeId, RestoreResolution, TrashBatchId, UserId } from '@archeion/shared';

import { NotFoundError, RestoreConflictError } from '../../domain/errors';
import type { DriveNode, Folder } from '../../domain/nodes/node';
import { suffixedName } from '../../domain/nodes/suffixedName';
import type { RestoreConflict } from '../../domain/trash/restoreConflict';
import type { AuditLog } from '../auth/ports';
import type { NodeEventLog } from '../shared/nodeEventLog';
import { recordEndedLinks, type EndedLinks } from './endedLinks';
import type { TrashBatch, TrashRepository, TrashTransaction } from './trashRepository';

export type RestoreItem = {
	readonly batchId: TrashBatchId;
	readonly resolution?: RestoreResolution;
};

export type RestoreFromTrashInput = {
	readonly ownerId: UserId;
	readonly items: ReadonlyArray<RestoreItem>;
	readonly requestId: string;
};

export type RestoreFromTrash = (input: RestoreFromTrashInput) => Promise<ReadonlyArray<DriveNode>>;

// The item that held the name, sent to the trash to make way for the one restored.
type Overwritten = {
	readonly nodeId: NodeId;
	readonly endedLinks: EndedLinks;
};

type Restored = {
	readonly node: DriveNode;
	readonly overwritten: Overwritten | null;
};

type RestoreOutcome = { readonly restored: Restored } | { readonly conflict: RestoreConflict };

// Past this many copies, renaming gives up rather than look further.
const MAX_SUFFIX_ATTEMPTS = 1000;
const FIRST_SUFFIX = 2;

export type RestoreFromTrashDependencies = {
	readonly trash: TrashRepository;
	readonly events: NodeEventLog;
	readonly auditLog: AuditLog;
};

/**
 * Brings trashed items back to where they were, or to the root when that folder is gone too.
 * All or nothing: if any item would take a name already in use and came without a resolution,
 * nothing is restored and every such conflict is reported at once.
 */
export function buildRestoreFromTrash({ trash, events, auditLog }: RestoreFromTrashDependencies): RestoreFromTrash {
	return async function restoreFromTrash(input: RestoreFromTrashInput): Promise<ReadonlyArray<DriveNode>> {
		const restored = await trash.runExclusive(input.ownerId, async (transaction) => {
			const outcomes: RestoreOutcome[] = [];

			// One at a time: an item restored earlier in the same request may take the name of a later one.
			for (const item of input.items) {
				outcomes.push(await restoreOne(transaction, item));
			}

			const conflicts = outcomes.flatMap((outcome) => ('conflict' in outcome ? [outcome.conflict] : []));

			if (conflicts.length > 0) {
				// Thrown inside the transaction: whatever was restored before the conflict is rolled back.
				throw new RestoreConflictError(conflicts);
			}

			return outcomes.flatMap((outcome) => ('restored' in outcome ? [outcome.restored] : []));
		});

		for (const { node, overwritten } of restored) {
			await events.record({ kind: 'restored', ownerId: input.ownerId, nodeId: node.id });

			if (overwritten !== null) {
				await events.record({ kind: 'trashed', ownerId: input.ownerId, nodeId: overwritten.nodeId });
				await recordEndedLinks(auditLog, { actorId: input.ownerId, requestId: input.requestId, ended: overwritten.endedLinks });
			}
		}

		return restored.map((item) => item.node);
	};
}

async function restoreOne(transaction: TrashTransaction, item: RestoreItem): Promise<RestoreOutcome> {
	const batch = await transaction.findBatch(item.batchId);

	if (batch === null) {
		throw new NotFoundError('Trash item not found');
	}

	const destination = await destinationOf(transaction, batch);
	const holder = await transaction.findNameHolder(destination.id, batch.root.name);

	if (holder === null) {
		return {
			restored: { node: await transaction.restore({ batchId: batch.id, parentId: destination.id, name: batch.root.name }), overwritten: null },
		};
	}

	if (item.resolution === undefined) {
		const destinationSummary = { id: destination.id, name: destination.name, isRoot: destination.parentId === null };

		return { conflict: { batchId: batch.id, name: batch.root.name, kind: batch.root.kind, destination: destinationSummary, existing: holder } };
	}

	if (item.resolution === 'overwrite') {
		// The item in the way goes to the trash, not away: overwriting can be undone.
		const trashed = await transaction.trash(holder.id);
		const node = await transaction.restore({ batchId: batch.id, parentId: destination.id, name: batch.root.name });

		return { restored: { node, overwritten: { nodeId: holder.id, endedLinks: trashed.endedLinks } } };
	}

	const freeName = await findFreeName(transaction, destination.id, batch.root);

	return { restored: { node: await transaction.restore({ batchId: batch.id, parentId: destination.id, name: freeName }), overwritten: null } };
}

async function destinationOf(transaction: TrashTransaction, batch: TrashBatch): Promise<Folder> {
	const originalParent = batch.root.parentId === null ? null : await transaction.findVisibleFolder(batch.root.parentId);

	return originalParent ?? (await transaction.findRootFolder());
}

async function findFreeName(transaction: TrashTransaction, folderId: NodeId, node: DriveNode): Promise<string> {
	for (let attempt = FIRST_SUFFIX; attempt < FIRST_SUFFIX + MAX_SUFFIX_ATTEMPTS; attempt += 1) {
		const candidate = suffixedName(node.name, node.kind, attempt);

		const holder = await transaction.findNameHolder(folderId, candidate);

		if (holder === null) {
			return candidate;
		}
	}

	throw new Error(`No free name for ${node.name} after ${MAX_SUFFIX_ATTEMPTS} attempts`);
}
