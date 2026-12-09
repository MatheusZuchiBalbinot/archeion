import type { StoredFile } from '../../domain/nodes/node';

// The text is empty for a photo.
export type ReadContent =
	| { readonly status: 'ready'; readonly text: string; readonly takenAt: Date | null }
	| { readonly status: 'unreadable' };

// A file too large to read is never downloaded, so it has no SHA-256.
export type FileReading = {
	readonly content: ReadContent;
	readonly sha256: string | null;
};

/**
 * Locally the API reads; in production an S3 event will run the same work in a Lambda. "unreadable" is a file it cannot
 * use (too large, damaged, an image without a date); a failure to reach the bytes throws.
 */
export interface ContentReader {
	read(file: StoredFile): Promise<FileReading>;
}
