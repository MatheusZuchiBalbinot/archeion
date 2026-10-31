import type { NodeId, UserId } from '@archeion/shared';

export type FolderSummary = {
	readonly childCount: number;
	readonly folderCount: number;
	readonly fileCount: number;
	readonly totalBytes: number;
};

// What was read from the file's current content; text is only its start, enough for an excerpt.
export type ContentDigest =
	| { readonly status: 'unread' }
	| { readonly status: 'unreadable' }
	| {
			readonly status: 'ready';
			readonly textStart: string;
			readonly wordCount: number;
			readonly pageCount: number;
			readonly slideCount: number;
			readonly takenAt: Date | null;
	  };

export type FileSummary = {
	readonly contentType: string;
	readonly versionCount: number;
	readonly activeLinkCount: number;
	readonly content: ContentDigest;
};

/**
 * Aggregates about one item for its details, each null when the item is not the owner's, is in
 * the trash, or is of the other kind.
 */
export interface NodeSummaries {
	// Everything under the folder, the trash left out.
	summarizeFolder(ownerId: UserId, folderId: NodeId): Promise<FolderSummary | null>;
	summarizeFile(ownerId: UserId, fileId: NodeId): Promise<FileSummary | null>;
}
