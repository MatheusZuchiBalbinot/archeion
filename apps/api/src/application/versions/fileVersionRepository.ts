import type { FileVersionId, NodeId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { StorageKey } from '../../domain/nodes/storageKey';

// `createdAt` is when it became the file's content.
export type FileVersion = {
	readonly id: FileVersionId;
	readonly sizeBytes: number;
	readonly contentType: string;
	readonly createdAt: Date;
	// Where the bytes live; never sent to a client.
	readonly storageKey: StorageKey;
};

export type VersionTarget = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly versionId: FileVersionId;
};

export type FileWithVersion = {
	readonly file: StoredFile;
	readonly version: FileVersion;
};

// Null where the indexer read nothing.
export type VersionTexts = {
	readonly earlier: string | null;
	readonly current: string | null;
};

export interface FileVersionRepository {
	// Newest first. Null when the file is not the owner's, or is in the trash.
	list(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<FileVersion> | null>;
	find(target: VersionTarget): Promise<FileWithVersion | null>;
	// Null when the file or the version is not there.
	findTexts(target: VersionTarget): Promise<VersionTexts | null>;
	// Inside the owner's transaction; the content the file had becomes the newest version. Null when the file or the
	// version is not there.
	restore(target: VersionTarget): Promise<StoredFile | null>;
	// Under the owner's lock; gives the bytes back and queues the object. Null when the file or the version is not there.
	remove(target: VersionTarget): Promise<StorageKey | null>;
}
