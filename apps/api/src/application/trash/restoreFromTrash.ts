import { RESTORE_RESOLUTION, type NodeId, type RestoreConflict, type RestoreResolution, type TrashBatchId, type UserId } from '@archeion/shared';

import { NotFoundError, RestoreConflictError } from '../../domain/errors';
import { firstFreeName } from '../../domain/nodes/firstFreeName';
import type { DriveNode, Folder } from '../../domain/nodes/node';
import type { DomainEvent } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import { recordEndedLinks, type EndedLinks } from './endedLinks';
import type { TrashBatch, TrashTransaction, TrashWithTrail } from './trashRepository';

export type RestoreItem = {
	readonly batchId: TrashBatchId;
	readonly resolution?: RestoreResolution;
};

export type RestoreFromTrashInput = {
	readonly ownerId: UserId;
	readonly items: ReadonlyArray<RestoreItem>;
	readonly requestId: string;
};

export type RestoredItems = {
	readonly items: ReadonlyArray<DriveNode>;
	// The links that going to the trash ended in what came back: they stay ended.
	readonly revokedLinkCount: number;
};

export type RestoreFromTrash = (input: RestoreFromTrashInput) => Promise<RestoredItems>;

export type RestoreFromTrashDependencies = {
	readonly transact: Transact<TrashWithTrail>;
};

// The item that held the name, sent to the trash to make way for the one restored.
type Overwritten = {
	readonly nodeId: NodeId;
	readonly endedLinks: EndedLinks;
};

type Restored = {
	readonly node: DriveNode;
	readonly overwritten: Overwritten | null;
	readonly revokedLinkCount: number;
};

type RestoreOutcome = { readonly restored: Restored } | { readonly conflict: RestoreConflict };

/**
 * Brings trashed items back to where they were, or to the root when that folder is gone too.
 * All or nothing: if any item would take a name already in use and came without a resolution,
 * nothing is restored and every such conflict is reported at once.
 */
export function buildRestoreFromTrash({ transact }: RestoreFromTrashDependencies): RestoreFromTrash {
	return async function restoreFromTrash(input: RestoreFromTrashInput): Promise<RestoredItems> {
		// An item overwritten goes to the trash, and the links that ends go to the trail, in the same transaction.
		async function restoreWithTrail({ trash, auditLog, events }: TrashWithTrail): Promise<ReadonlyArray<Restored>> {
			const done = await trash.runExclusive(input.ownerId, (transaction) => restoreAll(transaction, input.items));

			for (const { overwritten } of done) {
				if (overwritten !== null) {
					await recordEndedLinks(auditLog, { actorId: input.ownerId, requestId: input.requestId, ended: overwritten.endedLinks });
				}
			}

			await events.publish(eventOfRestore(input.ownerId, done));

			return done;
		}

		const restored = await transact(input.ownerId, restoreWithTrail);

		const revokedLinkCount = restored.reduce((sum, item) => sum + item.revokedLinkCount, 0);

		return { items: restored.map((item) => item.node), revokedLinkCount };
	};
}

// The items back where they landed, and those they overwrote, gone to the trash in their place.
function eventOfRestore(ownerId: UserId, restored: ReadonlyArray<Restored>): DomainEvent {
	const nodeIds = restored.map(({ node }) => node.id);
	const overwrittenIds = restored.flatMap(({ overwritten }) => (overwritten === null ? [] : [overwritten.nodeId]));
	const toFolderIds = restored.flatMap(({ node }) => (node.parentId === null ? [] : [node.parentId]));

	return { type: 'items_restored', ownerId, nodeIds, overwrittenIds, toFolderIds };
}

async function restoreAll(transaction: TrashTransaction, items: ReadonlyArray<RestoreItem>): Promise<ReadonlyArray<Restored>> {
	const outcomes: RestoreOutcome[] = [];

	// One at a time: an item restored earlier in the same request may take the name of a later one.
	for (const item of items) {
		outcomes.push(await restoreOne(transaction, item));
	}

	const conflicts = outcomes.flatMap((outcome) => ('conflict' in outcome ? [outcome.conflict] : []));

	if (conflicts.length > 0) {
		// Thrown inside the transaction: whatever was restored before the conflict is rolled back.
		throw new RestoreConflictError(conflicts);
	}

	return outcomes.flatMap((outcome) => ('restored' in outcome ? [outcome.restored] : []));
}

async function restoreOne(transaction: TrashTransaction, item: RestoreItem): Promise<RestoreOutcome> {
	const batch = await transaction.findBatch(item.batchId);

	if (batch === null) {
		throw new NotFoundError('Trash item not found');
	}

	const destination = await destinationOf(transaction, batch);
	const holder = await transaction.findNameHolder(destination.id, batch.root.name);
	// Counted while the batch is still in the trash: a restore takes its items out of it.
	const revokedLinkCount = await transaction.countLinksEndedBy(batch.id);

	if (holder === null) {
		const node = await transaction.restore({ batchId: batch.id, parentId: destination.id, name: batch.root.name });

		return { restored: { node, overwritten: null, revokedLinkCount } };
	}

	if (item.resolution === undefined) {
		const destinationSummary = { id: destination.id, name: destination.name, isRoot: destination.parentId === null };

		return { conflict: { batchId: batch.id, name: batch.root.name, kind: batch.root.kind, destination: destinationSummary, existing: holder } };
	}

	if (item.resolution === RESTORE_RESOLUTION.overwrite) {
		// The item in the way goes to the trash, not away: overwriting can be undone.
		const trashed = await transaction.trash(holder.id);
		const node = await transaction.restore({ batchId: batch.id, parentId: destination.id, name: batch.root.name });

		return { restored: { node, overwritten: { nodeId: holder.id, endedLinks: trashed.endedLinks }, revokedLinkCount } };
	}

	const freeName = await findFreeName(transaction, destination.id, batch.root);

	const node = await transaction.restore({ batchId: batch.id, parentId: destination.id, name: freeName });

	return { restored: { node, overwritten: null, revokedLinkCount } };
}

async function destinationOf(transaction: TrashTransaction, batch: TrashBatch): Promise<Folder> {
	const originalParent = batch.root.parentId === null ? null : await transaction.findVisibleFolder(batch.root.parentId);

	return originalParent ?? (await transaction.findRootFolder());
}

async function findFreeName(transaction: TrashTransaction, folderId: NodeId, node: DriveNode): Promise<string> {
	const isTaken = async (candidate: string): Promise<boolean> => (await transaction.findNameHolder(folderId, candidate)) !== null;

	return firstFreeName({ name: node.name, kind: node.kind, isTaken });
}
