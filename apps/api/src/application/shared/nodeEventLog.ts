import type { NodeEventKind, NodeId, UserId } from '@archeion/shared';

export type NewNodeEvent =
	| { readonly kind: 'created' | 'renamed' | 'received'; readonly ownerId: UserId; readonly nodeId: NodeId; readonly name: string }
	| { readonly kind: 'moved'; readonly ownerId: UserId; readonly nodeId: NodeId; readonly folderId: NodeId }
	| { readonly kind: 'rewound'; readonly ownerId: UserId; readonly nodeId: NodeId; readonly rewoundTo: Date }
	| {
			readonly kind: 'restored' | 'shared' | 'updated' | 'link_opened' | 'unshared' | 'trashed';
			readonly ownerId: UserId;
			readonly nodeId: NodeId;
	  };

// The owner opening a file, which happens again and again: one line per stretch of time is enough.
// Opening a file again within this time writes no new line: a history of every glance tells nothing.
export const ACCESS_QUIET_MS = 30 * 60 * 1000;

export type NewAccessEvent = {
	readonly kind: 'viewed' | 'downloaded' | 'link_opened';
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	// No new line when the same kind was recorded for the file this recently.
	readonly quietMs: number;
};

export type NodeEvent = {
	readonly kind: NodeEventKind;
	readonly at: Date;
	readonly name: string | null;
	// The folder it was moved to, as it is now: null when it is gone.
	readonly folder: { readonly id: NodeId; readonly name: string; readonly isRoot: boolean } | null;
	readonly rewoundTo: Date | null;
};

/**
 * The history of items, for their activity. Written after the change it tells of has been
 * committed: a history line that fails to be written never undoes the change. Completing an upload
 * is the exception, its line written by the upload's own commit: the notifications of what arrived
 * read it, and a file without it would never be announced.
 */
export interface NodeEventLog {
	record(event: NewNodeEvent): Promise<void>;
	// The lines of a change to many items at once, in one statement.
	recordAll(events: ReadonlyArray<NewNodeEvent>): Promise<void>;
	// Skipped when the same kind was recorded for the file within the quiet time, two at once included.
	recordAccess(event: NewAccessEvent): Promise<void>;
	// Newest first, at most `limit`.
	listForNode(ownerId: UserId, nodeId: NodeId, limit: number): Promise<ReadonlyArray<NodeEvent>>;
	// Deletes at most `limit` events of these kinds from before the date; returns how many went.
	deleteOlderThan(kinds: ReadonlyArray<NodeEventKind>, before: Date, limit: number): Promise<number>;
}
