import type { NodeId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { ReadContent } from './contentReader';

// A failure to reach or read the bytes is recorded too, so the file is not tried on every round: it
// is tried again once the retry delay has passed, or at once when new content makes the row stale.
export type ContentResult = ReadContent | { readonly status: 'failed' };

export type ContentRecord = {
	readonly file: StoredFile;
	readonly result: ContentResult;
	readonly sha256: string | null;
};

// The content of a file as the assistant sees it: read, not read yet, or not readable.
export type FileContentState =
	{ readonly status: 'unread' } | { readonly status: 'unreadable' | 'failed' } | { readonly status: 'ready'; readonly text: string };

export type UnreadContentQuery = {
	readonly contentTypes: ReadonlyArray<string>;
	// A failed read is listed again once it is this old.
	readonly retryFailedAfterSeconds: number;
	// Past this many failures in a row, the content is not listed again until it changes.
	readonly maxFailedReads: number;
	readonly limit: number;
};

export interface FileContentRepository {
	// Ready files of these types whose current content was never read, or whose last read failed long
	// enough ago and not too many times, newest change first, any owner.
	listUnread(query: UnreadContentQuery): Promise<ReadonlyArray<StoredFile>>;
	// Marks the ready files of any other type as read, so they stop waiting for a reader there is not.
	markUnreadableRead(contentTypes: ReadonlyArray<string>): Promise<void>;
	// Replaces what was read from the file before.
	save(record: ContentRecord): Promise<void>;
	// Null when the file is not the owner's or is in the trash.
	findContent(ownerId: UserId, fileId: NodeId): Promise<{ readonly file: StoredFile; readonly content: FileContentState } | null>;
}
