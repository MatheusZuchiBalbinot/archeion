import { MAX_COLLECTIONS, type CollectionId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { CollectionDetails, CollectionRepository, CollectionView } from './collectionRepository';

export type CollectionTarget = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
};

export type CreateCollectionInput = {
	readonly ownerId: UserId;
	readonly details: CollectionDetails;
};

export type UpdateCollectionInput = CollectionTarget & {
	readonly details: CollectionDetails;
};

export type RemoveCollectionInput = CollectionTarget & {
	readonly requestId: string;
};

export type ManageCollectionsDependencies = {
	readonly collections: CollectionRepository;
	readonly auditLog: AuditLog;
};

export type ManageCollections = {
	readonly list: (ownerId: UserId) => Promise<ReadonlyArray<CollectionView>>;
	readonly create: (input: CreateCollectionInput) => Promise<CollectionView>;
	readonly update: (input: UpdateCollectionInput) => Promise<CollectionView>;
	// Deletes the collection only: its items stay where they are. Its album links end with it.
	readonly remove: (input: RemoveCollectionInput) => Promise<void>;
};

/**
 * The owner's collections: list them, make one, edit one, delete one. Anything of someone else is a 404.
 */
export function buildManageCollections({ collections, auditLog }: ManageCollectionsDependencies): ManageCollections {
	async function update(input: UpdateCollectionInput): Promise<CollectionView> {
		const updated = await collections.update(input.ownerId, input.collectionId, input.details);

		if (updated === null) {
			throw new NotFoundError('Collection not found');
		}

		return updated;
	}

	async function remove(input: RemoveCollectionInput): Promise<void> {
		const removed = await collections.remove(input.ownerId, input.collectionId);

		if (removed === null) {
			throw new NotFoundError('Collection not found');
		}

		// Ending a link is a security event wherever it happens, the same as revoking it by hand.
		for (let ended = 0; ended < removed.endedAlbumLinks; ended += 1) {
			await auditLog.record({ actorId: input.ownerId, action: 'album_link_revoked', requestId: input.requestId });
		}
	}

	return {
		list: (ownerId) => collections.list(ownerId),
		create: (input) => collections.create(input.ownerId, input.details, MAX_COLLECTIONS),
		update,
		remove,
	};
}
