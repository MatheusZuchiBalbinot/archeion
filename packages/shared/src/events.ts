import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

export type DriveEventType = (typeof DRIVE_EVENT_TYPES)[number];

export type AccountEventType = (typeof ACCOUNT_EVENT_TYPES)[number];

export type DriveChange = z.infer<typeof driveChangeSchema>;

export type DriveStreamEvent = (typeof DRIVE_STREAM_EVENTS)[number];

// What happened to the drive, as the owner's open pages hear it: each one tells them what to fetch
// again. A copy and a rewind run in the background; their events say how far they got.
export const DRIVE_EVENT_TYPES = [
	'folder_created',
	'item_renamed',
	'items_moved',
	'items_trashed',
	'items_restored',
	'items_deleted',
	'file_uploaded',
	'item_copied',
	'copy_progressed',
	'copy_finished',
	'file_version_restored',
	'folder_rewound',
	'rewind_failed',
	'share_link_created',
	'share_link_revoked',
] as const;

// What happened to the account, for the emails that tell its address. Never sent to the pages.
export const ACCOUNT_EVENT_TYPES = [
	'account_link_created',
	'sign_up_address_taken',
	'email_change_address_taken',
	'email_changed',
	'password_changed',
] as const;

// As a tuple too: the database's enum is built from the same list.
export const DOMAIN_EVENT_TYPES = [...DRIVE_EVENT_TYPES, ...ACCOUNT_EVENT_TYPES] as const;

export const DOMAIN_EVENT_TYPE = literalsOf(DOMAIN_EVENT_TYPES);

export const DRIVE_EVENT_TYPE = literalsOf(DRIVE_EVENT_TYPES);

// One message of the event stream: the folders whose listings changed, when the event knows them,
// and the copy or rewind it is about. Never a name: the page fetches what it shows.
export const driveChangeSchema = z.object({
	type: z.enum(DRIVE_EVENT_TYPES),
	folderIds: z.array(nodeIdSchema),
	jobId: z.uuid().nullable(),
});

// The event stream's kinds of message: a change (its data a DriveChange), or word that changes may have
// gone unheard (its data empty), so the page fetches everything again.
export const DRIVE_STREAM_EVENTS = ['change', 'resync'] as const;

export const DRIVE_STREAM_EVENT = literalsOf(DRIVE_STREAM_EVENTS);
