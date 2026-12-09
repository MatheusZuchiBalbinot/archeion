import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';

// Their rows are gone, the bytes may not be. None is ever given up: a key the storage keeps waits longer after each
// try, up to an hour.
export interface ObjectDeletionQueue {
	// The longest waiting first.
	listForOwner(ownerId: UserId, limit: number): Promise<ReadonlyArray<StorageKey>>;
	// Anyone's, the longest waiting first.
	listAny(limit: number): Promise<ReadonlyArray<StorageKey>>;
	forget(storageKeys: ReadonlyArray<StorageKey>): Promise<void>;
	// Each waits longer than after its last try.
	postpone(storageKeys: ReadonlyArray<StorageKey>, error: string): Promise<void>;
}
