import type { NodeId, SearchType, UserId } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';
import type { NodeSortKey } from '../nodes/nodeRepository';

// Newest first: when it was starred (Favorites) or last changed (Recent), then the id.
export type TimeSortKey = {
	readonly at: Date;
	readonly id: NodeId;
};

export type NodeLocation = {
	readonly id: NodeId;
	readonly name: string;
	readonly isRoot: boolean;
};

export type LocatedEntry<TSortKey> = {
	readonly node: DriveNode;
	readonly location: NodeLocation;
	// When the last of its active share links expires; null when it has none.
	readonly sharedUntil: Date | null;
	readonly sortKey: TSortKey;
};

export type ViewQuery<TSortKey> = {
	readonly ownerId: UserId;
	readonly after: TSortKey | null;
	readonly limit: number;
};

export type SearchViewQuery = ViewQuery<NodeSortKey> & {
	readonly text: string;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
};

/**
 * The views of the drive that cut across folders. Each is scoped to the owner and leaves out the
 * root, the trash and pending uploads.
 */
export interface NodeViews {
	listStarred(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files only: a folder changes whenever it is renamed or moved, which is not "worked on".
	listRecentFiles(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files with at least one active share link, by name.
	listShared(query: ViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// Folders and files whose name contains the text, ignoring case, folders first and by name.
	search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
}
