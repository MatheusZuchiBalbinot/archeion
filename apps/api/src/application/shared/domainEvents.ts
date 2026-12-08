import type { AccountEventType, CopyJobId, DomainEventType, FileCategory, Language, NodeId, RewindJobId, UserId } from '@archeion/shared';

import type { FILE_ARRIVALS } from '../../constants/archeion';
import type { AccountLinkId } from '../../domain/users/accountLinkId';

export type FileArrival = (typeof FILE_ARRIVALS)[number];

// What happened to an owner's drive or account, told by the use case that made it happen. Never
// a token or a password: an event is kept, and read back by whoever hears it.
export type DomainEvent =
	| (Owned & { readonly type: 'folder_created'; readonly folderId: NodeId; readonly parentId: NodeId; readonly name: string })
	| (Owned & { readonly type: 'item_renamed'; readonly nodeId: NodeId; readonly parentId: NodeId; readonly name: string })
	| (Owned & {
			readonly type: 'items_moved';
			readonly nodeIds: ReadonlyArray<NodeId>;
			readonly fromFolderIds: ReadonlyArray<NodeId>;
			readonly toFolderId: NodeId;
	  })
	// Only the items sent: what was inside a folder went along, and its own history does not change.
	| (Owned & { readonly type: 'items_trashed'; readonly nodeIds: ReadonlyArray<NodeId>; readonly fromFolderIds: ReadonlyArray<NodeId> })
	// An item in the way of a restored one went to the trash in its place.
	| (Owned & {
			readonly type: 'items_restored';
			readonly nodeIds: ReadonlyArray<NodeId>;
			readonly overwrittenIds: ReadonlyArray<NodeId>;
			readonly toFolderIds: ReadonlyArray<NodeId>;
	  })
	| (Owned & { readonly type: 'items_deleted'; readonly count: number })
	| (Owned & {
			readonly type: 'file_uploaded';
			readonly fileId: NodeId;
			readonly folderId: NodeId;
			readonly name: string;
			readonly arrival: FileArrival;
			readonly category: FileCategory;
			readonly sizeBytes: number;
	  })
	// A folder's copy has its files still to come, through the copy job.
	| (Owned & {
			readonly type: 'item_copied';
			readonly nodeId: NodeId;
			readonly folderId: NodeId;
			readonly name: string;
			readonly copyJobId: CopyJobId | null;
	  })
	| (Owned & { readonly type: 'copy_progressed'; readonly copyJobId: CopyJobId; readonly folderId: NodeId })
	| (Owned & { readonly type: 'copy_finished'; readonly copyJobId: CopyJobId; readonly folderId: NodeId })
	| (Owned & { readonly type: 'file_version_restored'; readonly fileId: NodeId; readonly folderId: NodeId })
	| (Owned & { readonly type: 'folder_rewound'; readonly folderId: NodeId; readonly rewoundTo: Date; readonly rewindJobId: RewindJobId })
	| (Owned & { readonly type: 'rewind_failed'; readonly folderId: NodeId; readonly rewindJobId: RewindJobId })
	| (Owned & {
			readonly type: 'share_link_created';
			readonly fileId: NodeId;
			readonly hasPassword: boolean;
			readonly expiresInSeconds: number;
	  })
	| (Owned & { readonly type: 'share_link_revoked'; readonly fileId: NodeId })
	// A link to email, made without its token: whoever sends the email makes the token then.
	| (Owned & { readonly type: 'account_link_created'; readonly linkId: AccountLinkId; readonly language: Language })
	| (Owned & { readonly type: 'sign_up_address_taken'; readonly language: Language })
	// The address asked for has another account: its owner hears of it, not the one who asked.
	| (Owned & { readonly type: 'email_change_address_taken'; readonly language: Language })
	| (Owned & { readonly type: 'email_changed'; readonly previousEmail: string; readonly language: Language })
	| (Owned & { readonly type: 'password_changed'; readonly language: Language });

export type DomainEventOf<T extends DomainEventType> = Extract<DomainEvent, { readonly type: T }>;

export type AccountEvent = DomainEventOf<AccountEventType>;

/**
 * Tells what happened, in the transaction of the change itself: the event, the item history it
 * makes, a delivery for each consumer that hears it, and a word to the owner's open pages all
 * commit with the change, or none of them does. Only the repositories of a transaction have it.
 */
export interface EventPublisher {
	publish(event: DomainEvent): Promise<void>;
}

type Owned = { readonly ownerId: UserId };
