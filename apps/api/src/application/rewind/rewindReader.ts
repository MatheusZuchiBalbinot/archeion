import type { FileVersionId, NodeId, TrashBatchId, UserId } from '@archeion/shared';

export type RewindItem = {
	readonly id: NodeId;
	readonly name: string;
	readonly kind: 'folder' | 'file';
};

// A file whose content changed after the moment, with the version it had then.
export type ContentRewind = RewindItem & {
	readonly versionId: FileVersionId;
};

// An item of the folder sent to the trash after the moment.
export type TrashRewind = RewindItem & {
	readonly batchId: TrashBatchId;
};

export type RewindQuery = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly at: Date;
	readonly limit: number;
};

/**
 * What changed in a folder and below it since a moment, read from the versions, the trash and the
 * dates of the items. Each list is short and bounded.
 */
export interface RewindReader {
	// Files there at the moment whose content changed since, each with the version current then.
	listContentChanges(query: RewindQuery): Promise<ReadonlyArray<ContentRewind>>;
	// Items made since, only the topmost of each new branch: trashing it takes the rest along.
	listCreatedSince(query: RewindQuery): Promise<ReadonlyArray<RewindItem>>;
	// Items there at the moment, sent to the trash since from the folder or below it.
	listTrashedSince(query: RewindQuery): Promise<ReadonlyArray<TrashRewind>>;
}
