import type { StoredFile } from '../../domain/nodes/node';

// What reading a file's content gave: its text (empty for a photo) and when a photo was taken.
export type ReadContent = { readonly status: 'ready'; readonly text: string; readonly takenAt: Date | null } | { readonly status: 'unreadable' };

// What a read gave, and the SHA-256 (hex) of the bytes when they were fetched: a file too large to
// read is never downloaded, so it has none.
export type FileReading = {
	readonly content: ReadContent;
	readonly sha256: string | null;
};

/**
 * Reads what a file holds. Locally the API does it itself; in production an S3 event will run the
 * same work in a Lambda. "unreadable" is a file it cannot use (too large, damaged, an
 * image without a date); a failure to reach the bytes throws.
 */
export interface ContentReader {
	read(file: StoredFile): Promise<FileReading>;
}
