import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';

// Objects of emptied files not deleted from storage yet: their rows are gone, the bytes may not be.
export interface ObjectDeletionQueue {
	// At most `limit` of the owner's, in no particular order.
	listForOwner(ownerId: UserId, limit: number): Promise<ReadonlyArray<StorageKey>>;
	// Anyone's, at most `limit`, in no particular order.
	listAny(limit: number): Promise<ReadonlyArray<StorageKey>>;
	forget(storageKeys: ReadonlyArray<StorageKey>): Promise<void>;
}
