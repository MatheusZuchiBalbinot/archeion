import type { ContentSample } from '../../domain/files/contentCheck';
import type { StorageKey } from '../../domain/nodes/storageKey';

export type UploadForm = {
	readonly url: string;
	readonly fields: Readonly<Record<string, string>>;
};

export type UploadFormInput = {
	readonly storageKey: StorageKey;
	readonly sizeBytes: number;
	readonly expiresInSeconds: number;
};

export type SampleInput = {
	readonly storageKey: StorageKey;
	readonly sizeBytes: number;
	readonly headBytes: number;
};

/**
 * An upload lands under a pending key and is published, where downloads reach it, only after its content passed the
 * check.
 */
export interface FileStorage {
	// The storage itself refuses a file of any other size than `sizeBytes`, or after the expiry.
	createUploadForm(input: UploadFormInput): Promise<UploadForm>;
	// Null when nothing was uploaded under that key.
	getPendingSize(storageKey: StorageKey): Promise<number | null>;
	samplePendingContent(input: SampleInput): Promise<ContentSample>;
	publish(storageKey: StorageKey, contentType: string): Promise<void>;
	deletePending(storageKey: StorageKey): Promise<void>;
	// At most 1000 per call. Returns the keys that are gone, those already missing included; a key not returned may still
	// be in storage.
	deletePublished(storageKeys: ReadonlyArray<StorageKey>): Promise<ReadonlyArray<StorageKey>>;
	// Inside storage, to a key of its own: a copy of a file never goes through the API. Throws when the source is gone.
	copyPublished(source: StorageKey, target: StorageKey): Promise<void>;
}
