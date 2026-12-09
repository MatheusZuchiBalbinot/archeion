import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

export type DriveEventType = (typeof DRIVE_EVENT_TYPES)[number];

export type AccountEventType = (typeof ACCOUNT_EVENT_TYPES)[number];

export type DriveChange = z.infer<typeof driveChangeSchema>;

// Each tells the owner's open pages what to fetch again. A copy's and a rewind's events say how far they got.
const DRIVE_EVENT_TYPES = [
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

// Never sent to the pages.
export const ACCOUNT_EVENT_TYPES = [
	'account_link_created',
	'sign_up_address_taken',
	'email_change_address_taken',
	'email_changed',
	'password_changed',
] as const;

// A tuple: the database's enum is built from the same list.
export const DOMAIN_EVENT_TYPES = [...DRIVE_EVENT_TYPES, ...ACCOUNT_EVENT_TYPES] as const;

export const DOMAIN_EVENT_TYPE = literalsOf(DOMAIN_EVENT_TYPES);

// Never a name: the page fetches what it shows.
export const driveChangeSchema = z.object({
	type: z.enum(DRIVE_EVENT_TYPES),
	folderIds: z.array(nodeIdSchema),
	jobId: z.uuid().nullable(),
});

// `resync`: changes may have gone unheard, so the page fetches everything again.
const DRIVE_STREAM_EVENTS = ['change', 'resync'] as const;

export const DRIVE_STREAM_EVENT = literalsOf(DRIVE_STREAM_EVENTS);
