import type { FileVersionId, NodeId, UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/files/storageKey';
import type { StoredFile } from '../../domain/nodes/node';

// An earlier content of a file. `createdAt` is when it became the file's content.
export type FileVersion = {
	readonly id: FileVersionId;
	readonly sizeBytes: number;
	readonly contentType: string;
	readonly createdAt: Date;
	// Where the bytes live; never sent to a client.
	readonly storageKey: StorageKey;
};

// One version of one file of one owner.
export type VersionTarget = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly versionId: FileVersionId;
};

export type FileWithVersion = {
	readonly file: StoredFile;
	readonly version: FileVersion;
};

export interface FileVersionRepository {
	// Newest first. Null when the file is not the owner's, or is in the trash.
	list(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<FileVersion> | null>;
	find(target: VersionTarget): Promise<FileWithVersion | null>;
	// Under the owner's lock: the version becomes the file's content, and the content it had becomes
	// the newest version. Null when the file or the version is not there.
	restore(target: VersionTarget): Promise<StoredFile | null>;
	// Under the owner's lock: deletes the version, gives its bytes back and queues its object for
	// deletion. Returns the object's key, or null when the file or the version is not there.
	remove(target: VersionTarget): Promise<StorageKey | null>;
}
