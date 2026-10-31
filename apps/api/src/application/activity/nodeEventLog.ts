import type { NodeId, UserId } from '@archeion/shared';

export type NodeEventKind = 'created' | 'renamed' | 'moved' | 'restored' | 'shared' | 'updated';

export type NewNodeEvent =
	| { readonly kind: 'created' | 'renamed'; readonly ownerId: UserId; readonly nodeId: NodeId; readonly name: string }
	| { readonly kind: 'moved'; readonly ownerId: UserId; readonly nodeId: NodeId; readonly folderId: NodeId }
	| { readonly kind: 'restored' | 'shared' | 'updated'; readonly ownerId: UserId; readonly nodeId: NodeId };

export type NodeEvent = {
	readonly kind: NodeEventKind;
	readonly at: Date;
	readonly name: string | null;
	// The folder it was moved to, as it is now: null when it is gone.
	readonly folder: { readonly id: NodeId; readonly name: string; readonly isRoot: boolean } | null;
};

/**
 * The history of items, for their activity. Written after the change it tells of has been
 * committed: a history line that fails to be written never undoes the change.
 */
export interface NodeEventLog {
	record(event: NewNodeEvent): Promise<void>;
	// Newest first, at most `limit`.
	listForNode(ownerId: UserId, nodeId: NodeId, limit: number): Promise<ReadonlyArray<NodeEvent>>;
}
