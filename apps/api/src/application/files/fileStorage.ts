import type { ContentSample } from '../../domain/files/contentCheck';
import type { StorageKey } from '../../domain/nodes/storageKey';

// A form the browser posts straight to storage: `fields` first, the file last.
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
 * Object storage (S3 in production, RustFS locally). An upload lands under a pending key and is
 * only published, where downloads can reach it, after its content passed the check.
 */
export interface FileStorage {
	// The storage itself refuses a file of any other size than `sizeBytes`, or after the expiry.
	createUploadForm(input: UploadFormInput): Promise<UploadForm>;
	// Null when nothing was uploaded under that key.
	getPendingSize(storageKey: StorageKey): Promise<number | null>;
	samplePendingContent(input: SampleInput): Promise<ContentSample>;
	publish(storageKey: StorageKey, contentType: string): Promise<void>;
	deletePending(storageKey: StorageKey): Promise<void>;
	// Deletes published objects, at most 1000 per call. Returns the keys that are gone, those
	// that were already missing included; a key not returned may still be in storage.
	deletePublished(storageKeys: ReadonlyArray<StorageKey>): Promise<ReadonlyArray<StorageKey>>;
	// A published object copied, inside storage, to a key of its own, published as well: a copy of a
	// file never goes through the API. Throws when the source is gone.
	copyPublished(source: StorageKey, target: StorageKey): Promise<void>;
}
