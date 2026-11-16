import { z } from 'zod';

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type SessionList = z.infer<typeof sessionListSchema>;

export type SecurityEventPage = z.infer<typeof securityEventPageSchema>;

// What the security trail keeps. The database holds the same list.
export const AUDIT_ACTIONS = [
	'sign_in',
	'sign_out',
	'sign_out_everywhere',
	'trash_emptied',
	'trash_items_deleted',
	'share_link_created',
	'share_link_revoked',
	// A share link given more time, its address unchanged.
	'share_link_extended',
	'upload_link_created',
	'upload_link_revoked',
	'album_link_created',
	'album_link_revoked',
	'folder_link_created',
	'folder_link_revoked',
	'account_deleted',
	'session_ended',
	// A sign-in the provider's answer did not check out for: no account is known, only the network.
	'sign_in_failed',
] as const;

const auditActionSchema = z.enum(AUDIT_ACTIONS);

export type SessionId = z.infer<typeof sessionIdSchema>;

export type AuditEventId = z.infer<typeof auditEventIdSchema>;

export const sessionIdSchema = z.uuid().brand<'SessionId'>();

export const auditEventIdSchema = z.uuid().brand<'AuditEventId'>();

// The sessions still open, newest first. No address nor device: neither is kept, on purpose.
export const sessionListSchema = z.object({
	items: z.array(
		z.object({
			id: sessionIdSchema,
			createdAt: z.iso.datetime(),
			lastSeenAt: z.iso.datetime(),
			// The one the request came from.
			isCurrent: z.boolean(),
		}),
	),
});

export const sessionParamsSchema = z.object({ sessionId: sessionIdSchema });

// The person's own security trail, newest first, a page at a time.
export const securityEventPageSchema = z.object({
	items: z.array(z.object({ id: auditEventIdSchema, action: auditActionSchema, occurredAt: z.iso.datetime() })),
	nextCursor: z.string().nullable(),
});
