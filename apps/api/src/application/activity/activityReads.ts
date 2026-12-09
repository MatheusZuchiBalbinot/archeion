import type { NodeEventKind, NodeId } from '@archeion/shared';

import type { LocatedEntry, ViewQuery } from '../shared/located';
import type { NodeEvent } from '../shared/nodeEventLog';
import type { InstantText } from '../shared/opaqueCursor';

// Events come newest first; the event's id breaks a tie in time.
export type ActivitySortKey = {
	readonly at: InstantText;
	readonly eventId: string;
};

export type ActivityScope =
	| { readonly kind: 'all' }
	| { readonly kind: 'folder'; readonly folderId: NodeId }
	| { readonly kind: 'item'; readonly nodeId: NodeId };

export type ActivityViewQuery = ViewQuery<ActivitySortKey> & {
	// Only these kinds of events; null for all of them.
	readonly eventKinds: ReadonlyArray<NodeEventKind> | null;
	readonly scope: ActivityScope;
};

export type ActivityEntry = LocatedEntry<ActivitySortKey> & {
	readonly event: NodeEvent;
};

export interface ActivityReads {
	// Newest first; items in the trash are left out.
	listActivity(query: ActivityViewQuery): Promise<ReadonlyArray<ActivityEntry>>;
}
