import type { NodeId, UserId } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';
import type { InstantText } from './opaqueCursor';

// Newest first: when it was starred (Favorites) or last changed (Recent), then the id.
export type TimeSortKey = {
	readonly at: InstantText;
	readonly id: NodeId;
};

export type NodeLocation = {
	readonly id: NodeId;
	readonly name: string;
	readonly isRoot: boolean;
};

// An item of a list that cuts across folders, with the folder it sits in: the drive's views,
// activity, documents, collections and notifications all list items this way.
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
