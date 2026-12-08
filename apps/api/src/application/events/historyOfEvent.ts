import type { DomainEventType } from '@archeion/shared';

import { FILE_ARRIVAL } from '../../constants/archeion';
import type { DomainEvent, DomainEventOf } from '../shared/domainEvents';
import type { NewNodeEvent } from '../shared/nodeEventLog';

type HistoryWriters = { readonly [Type in DomainEventType]: (event: DomainEventOf<Type>) => ReadonlyArray<NewNodeEvent> };

const NOTHING: ReadonlyArray<NewNodeEvent> = [];

// One for each type: a new event does not compile until it says what it writes in the history.
const HISTORY_WRITERS: HistoryWriters = {
	folder_created: ({ ownerId, folderId, name }) => [{ kind: 'created', ownerId, nodeId: folderId, name }],
	item_renamed: ({ ownerId, nodeId, name }) => [{ kind: 'renamed', ownerId, nodeId, name }],
	items_moved: ({ ownerId, nodeIds, toFolderId }) => nodeIds.map((nodeId) => ({ kind: 'moved', ownerId, nodeId, folderId: toFolderId })),
	items_trashed: ({ ownerId, nodeIds }) => nodeIds.map((nodeId) => ({ kind: 'trashed', ownerId, nodeId })),
	items_restored: ({ ownerId, nodeIds, overwrittenIds }) => [
		...nodeIds.map((nodeId): NewNodeEvent => ({ kind: 'restored', ownerId, nodeId })),
		...overwrittenIds.map((nodeId): NewNodeEvent => ({ kind: 'trashed', ownerId, nodeId })),
	],
	items_deleted: () => NOTHING,
	file_uploaded: (event) => [arrivalOf(event)],
	item_copied: ({ ownerId, nodeId, name }) => [{ kind: 'created', ownerId, nodeId, name }],
	copy_progressed: () => NOTHING,
	copy_finished: () => NOTHING,
	file_version_restored: ({ ownerId, fileId }) => [{ kind: 'updated', ownerId, nodeId: fileId }],
	folder_rewound: ({ ownerId, folderId, rewoundTo }) => [{ kind: 'rewound', ownerId, nodeId: folderId, rewoundTo }],
	rewind_failed: () => NOTHING,
	share_link_created: ({ ownerId, fileId }) => [{ kind: 'shared', ownerId, nodeId: fileId }],
	share_link_revoked: ({ ownerId, fileId }) => [{ kind: 'unshared', ownerId, nodeId: fileId }],
	account_link_created: () => NOTHING,
	sign_up_address_taken: () => NOTHING,
	email_change_address_taken: () => NOTHING,
	email_changed: () => NOTHING,
	password_changed: () => NOTHING,
};

/**
 * The lines of item history an event writes, in its own transaction: what the activity, the
 * notifications and the rewind read.
 */
export function historyOfEvent(event: DomainEvent): ReadonlyArray<NewNodeEvent> {
	return writeHistory(event.type, event);
}

function writeHistory<Type extends DomainEventType>(type: Type, event: DomainEventOf<Type>): ReadonlyArray<NewNodeEvent> {
	const write: (event: DomainEventOf<Type>) => ReadonlyArray<NewNodeEvent> = HISTORY_WRITERS[type];

	return write(event);
}

// A new content keeps the name it had: only a file that is new to the drive writes its name.
function arrivalOf(event: DomainEventOf<'file_uploaded'>): NewNodeEvent {
	const { ownerId, fileId: nodeId, name } = event;

	if (event.arrival === FILE_ARRIVAL.updated) {
		return { kind: 'updated', ownerId, nodeId };
	}

	return { kind: event.arrival, ownerId, nodeId, name };
}
