import { z } from 'zod';

import { copyJobIdSchema, fileCategorySchema, languageSchema, nodeIdSchema, rewindJobIdSchema, userIdSchema } from '@archeion/shared';

import type { DomainEvent } from '../../application/shared/domainEvents';
import { FILE_ARRIVALS } from '../../constants/archeion';
import { accountLinkIdSchema } from '../../domain/users/accountLinkId';

// An event as `domain_events` keeps it: the type and the owner in columns, the rest as JSON.
export type DomainEventRow = {
	readonly type: string;
	readonly ownerId: string;
	readonly payload: unknown;
};

const ownerId = userIdSchema;
const nodeIds = z.array(nodeIdSchema);
const language = languageSchema;

// The payloads read back, dates from their JSON text. Checked against the union by `toDomainEvent`.
const domainEventSchema = z.discriminatedUnion('type', [
	z.object({ type: z.literal('folder_created'), ownerId, folderId: nodeIdSchema, parentId: nodeIdSchema, name: z.string() }),
	z.object({ type: z.literal('item_renamed'), ownerId, nodeId: nodeIdSchema, parentId: nodeIdSchema, name: z.string() }),
	z.object({ type: z.literal('items_moved'), ownerId, nodeIds, fromFolderIds: nodeIds, toFolderId: nodeIdSchema }),
	z.object({ type: z.literal('items_trashed'), ownerId, nodeIds, fromFolderIds: nodeIds }),
	z.object({ type: z.literal('items_restored'), ownerId, nodeIds, overwrittenIds: nodeIds, toFolderIds: nodeIds }),
	z.object({ type: z.literal('items_deleted'), ownerId, count: z.number().int() }),
	z.object({
		type: z.literal('file_uploaded'),
		ownerId,
		fileId: nodeIdSchema,
		folderId: nodeIdSchema,
		name: z.string(),
		arrival: z.enum(FILE_ARRIVALS),
		category: fileCategorySchema,
		sizeBytes: z.number().int(),
	}),
	z.object({
		type: z.literal('item_copied'),
		ownerId,
		nodeId: nodeIdSchema,
		folderId: nodeIdSchema,
		name: z.string(),
		copyJobId: copyJobIdSchema.nullable(),
	}),
	z.object({ type: z.literal('copy_progressed'), ownerId, copyJobId: copyJobIdSchema, folderId: nodeIdSchema }),
	z.object({ type: z.literal('copy_finished'), ownerId, copyJobId: copyJobIdSchema, folderId: nodeIdSchema }),
	z.object({ type: z.literal('file_version_restored'), ownerId, fileId: nodeIdSchema, folderId: nodeIdSchema }),
	z.object({ type: z.literal('folder_rewound'), ownerId, folderId: nodeIdSchema, rewoundTo: z.coerce.date(), rewindJobId: rewindJobIdSchema }),
	z.object({ type: z.literal('rewind_failed'), ownerId, folderId: nodeIdSchema, rewindJobId: rewindJobIdSchema }),
	z.object({ type: z.literal('share_link_created'), ownerId, fileId: nodeIdSchema, hasPassword: z.boolean(), expiresInSeconds: z.number().int() }),
	z.object({ type: z.literal('share_link_revoked'), ownerId, fileId: nodeIdSchema }),
	z.object({ type: z.literal('account_link_created'), ownerId, linkId: accountLinkIdSchema, language }),
	z.object({ type: z.literal('sign_up_address_taken'), ownerId, language }),
	z.object({ type: z.literal('email_change_address_taken'), ownerId, language }),
	z.object({ type: z.literal('email_changed'), ownerId, previousEmail: z.string(), language }),
	z.object({ type: z.literal('password_changed'), ownerId, language }),
]);

const payloadSchema = z.looseObject({});

/**
 * Reads a stored event back. Throws when the row does not make an event the app knows: one kept by
 * a version of the app that wrote it otherwise.
 */
export function toDomainEvent(row: DomainEventRow): DomainEvent {
	const payload = payloadSchema.parse(row.payload);

	return domainEventSchema.parse({ ...payload, type: row.type, ownerId: row.ownerId });
}
