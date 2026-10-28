import { randomUUID } from 'node:crypto';
import { z } from 'zod';

// The object's key in storage: a UUID the API generates, never the name the person gave.
export type StorageKey = z.infer<typeof storageKeySchema>;

export const storageKeySchema = z.uuid().brand<'StorageKey'>();

export function newStorageKey(): StorageKey {
	return storageKeySchema.parse(randomUUID());
}
