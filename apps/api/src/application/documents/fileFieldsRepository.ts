import type { NodeId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { ExtractedFields } from './extractedFields';

export type StoredFields = ExtractedFields & {
	readonly extractedAt: Date;
};

export type UnreadDocuments = {
	readonly fileIds: ReadonlyArray<NodeId>;
	readonly total: number;
};

export interface FileFieldsRepository {
	// Replaces what was read from the file before, marked with the content it was read from.
	save(file: StoredFile, fields: ExtractedFields): Promise<StoredFields>;
	// So reading all leaves the content out.
	markUnusable(file: StoredFile): Promise<void>;
	// Null when nothing was read from the file's current content, or the file is not the owner's.
	findCurrent(ownerId: UserId, fileId: NodeId): Promise<StoredFields | null>;
	// Current text that reads like a document (one of `hints`), with no fields and no unusable answer for it yet: at most
	// `limit`, and how many in all.
	listUnread(ownerId: UserId, hints: ReadonlyArray<string>, limit: number): Promise<UnreadDocuments>;
}
