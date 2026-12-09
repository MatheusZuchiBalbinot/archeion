import type { CollectionId, NodeId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';

// Its files only, outside the trash, in the person's order.
export type AlbumContents = {
	readonly name: string;
	readonly description: string | null;
	readonly files: ReadonlyArray<StoredFile>;
	// One of the files, or none.
	readonly coverId: NodeId | null;
};

export type AlbumContentsQuery = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
	readonly maxFiles: number;
};

/** The folders, the trash and the paging of the drive stay on the other side of this port. */
export interface AlbumCatalog {
	// Null when the collection is gone.
	contentsOf(query: AlbumContentsQuery): Promise<AlbumContents | null>;
}
