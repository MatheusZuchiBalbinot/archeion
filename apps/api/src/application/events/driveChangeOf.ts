import type { DomainEventType, DriveChange, DriveEventType, NodeId } from '@archeion/shared';

import type { DomainEvent, DomainEventOf } from '../shared/domainEvents';

type ChangeReaders = { readonly [Type in DomainEventType]: (event: DomainEventOf<Type>) => DriveChange | null };

// One for each type: a new event does not compile until it says what the pages hear of it.
const CHANGE_READERS: ChangeReaders = {
	folder_created: (event) => aboutFolders(event.type, [event.parentId]),
	item_renamed: (event) => aboutFolders(event.type, [event.parentId]),
	items_moved: (event) => aboutFolders(event.type, [...event.fromFolderIds, event.toFolderId]),
	items_trashed: (event) => aboutFolders(event.type, event.fromFolderIds),
	items_restored: (event) => aboutFolders(event.type, event.toFolderIds),
	items_deleted: (event) => aboutFolders(event.type, []),
	file_uploaded: (event) => aboutFolders(event.type, [event.folderId]),
	item_copied: (event) => ({ type: event.type, folderIds: [event.folderId], jobId: event.copyJobId }),
	copy_progressed: (event) => ({ type: event.type, folderIds: [event.folderId], jobId: event.copyJobId }),
	copy_finished: (event) => ({ type: event.type, folderIds: [event.folderId], jobId: event.copyJobId }),
	file_version_restored: (event) => aboutFolders(event.type, [event.folderId]),
	folder_rewound: (event) => ({ type: event.type, folderIds: [event.folderId], jobId: event.rewindJobId }),
	rewind_failed: (event) => ({ type: event.type, folderIds: [event.folderId], jobId: event.rewindJobId }),
	share_link_created: (event) => aboutFolders(event.type, []),
	share_link_revoked: (event) => aboutFolders(event.type, []),
	account_link_created: () => null,
	sign_up_address_taken: () => null,
	email_change_address_taken: () => null,
	email_changed: () => null,
	password_changed: () => null,
};

/**
 * What the owner's open pages hear of an event: its type, the folders whose listings changed and
 * the job it is about. Null for what happened to the account, which only its emails tell.
 */
export function driveChangeOf(event: DomainEvent): DriveChange | null {
	return readChange(event.type, event);
}

function readChange<Type extends DomainEventType>(type: Type, event: DomainEventOf<Type>): DriveChange | null {
	const read: (event: DomainEventOf<Type>) => DriveChange | null = CHANGE_READERS[type];

	return read(event);
}

function aboutFolders(type: DriveEventType, folderIds: ReadonlyArray<NodeId>): DriveChange {
	return { type, folderIds: [...new Set(folderIds)], jobId: null };
}
