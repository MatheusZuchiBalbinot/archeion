import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';

// Objects of emptied files not deleted from storage yet: their rows are gone, the bytes may not be.
// None is ever given up: a key the storage keeps waits longer after each try, up to an hour.
export interface ObjectDeletionQueue {
	// At most `limit` of the owner's whose wait is over, the longest waiting first.
	listForOwner(ownerId: UserId, limit: number): Promise<ReadonlyArray<StorageKey>>;
	// Anyone's whose wait is over, at most `limit`, the longest waiting first.
	listAny(limit: number): Promise<ReadonlyArray<StorageKey>>;
	forget(storageKeys: ReadonlyArray<StorageKey>): Promise<void>;
	// Puts the keys back to wait, each longer than after its last try, with what went wrong.
	postpone(storageKeys: ReadonlyArray<StorageKey>, error: string): Promise<void>;
}
