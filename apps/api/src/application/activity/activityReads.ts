import type { NodeEventKind } from '@archeion/shared';

import type { LocatedEntry, ViewQuery } from '../shared/located';
import type { NodeEvent } from '../shared/nodeEventLog';
import type { InstantText } from '../shared/opaqueCursor';

// Events come newest first; the event's id breaks a tie in time.
export type ActivitySortKey = {
	readonly at: InstantText;
	readonly eventId: string;
};

export type ActivityViewQuery = ViewQuery<ActivitySortKey> & {
	// Only these kinds of events; null for all of them.
	readonly eventKinds: ReadonlyArray<NodeEventKind> | null;
};

// What happened, with the item it happened to as it is now.
export type ActivityEntry = LocatedEntry<ActivitySortKey> & {
	readonly event: NodeEvent;
};

export interface ActivityReads {
	// What happened to the owner's items, newest first; items in the trash are left out.
	listActivity(query: ActivityViewQuery): Promise<ReadonlyArray<ActivityEntry>>;
}
