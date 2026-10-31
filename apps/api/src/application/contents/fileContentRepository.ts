import type { NodeId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { ReadContent } from './contentReader';

// A failure is recorded too, so a file that cannot be read is not tried on every round; new
// content makes the row stale and the file is tried again.
export type ContentResult = ReadContent | { readonly status: 'failed' };

export type ContentRecord = {
	readonly file: StoredFile;
	readonly result: ContentResult;
};

// The content of a file as the assistant sees it: read, not read yet, or not readable.
export type FileContentState =
	{ readonly status: 'unread' } | { readonly status: 'unreadable' | 'failed' } | { readonly status: 'ready'; readonly text: string };

export interface FileContentRepository {
	// Ready files of these types whose current content was never read, newest change first, any owner.
	listUnread(contentTypes: ReadonlyArray<string>, limit: number): Promise<ReadonlyArray<StoredFile>>;
	// Replaces what was read from the file before.
	save(record: ContentRecord): Promise<void>;
	// Null when the file is not the owner's or is in the trash.
	findContent(ownerId: UserId, fileId: NodeId): Promise<{ readonly file: StoredFile; readonly content: FileContentState } | null>;
}
