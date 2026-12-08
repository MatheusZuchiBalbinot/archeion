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
	// A sign-in with a wrong email or password: no account is named, only the network.
	'sign_in_failed',
	// The address confirmed by its link: the account exists from here on.
	'account_created',
	'password_changed',
	// A new password chosen through the emailed link: every session ends with it.
	'password_reset',
	'email_changed',
] as const;

const auditActionSchema = z.enum(AUDIT_ACTIONS);

export type SessionId = z.infer<typeof sessionIdSchema>;

export type AuditEventId = z.infer<typeof auditEventIdSchema>;

export const sessionIdSchema = z.uuid().brand<'SessionId'>();

export const auditEventIdSchema = z.uuid().brand<'AuditEventId'>();

// A name the person gives a session ("notebook de casa"), to tell it from the others. Short, and
// only theirs to read.
export const MAX_SESSION_LABEL_LENGTH = 60;

// The sessions still open, newest first. No address nor device: neither is kept, on purpose.
export const sessionListSchema = z.object({
	items: z.array(
		z.object({
			id: sessionIdSchema,
			createdAt: z.iso.datetime(),
			lastSeenAt: z.iso.datetime(),
			// The one the request came from.
			isCurrent: z.boolean(),
			// Null until the person names it.
			label: z.string().nullable(),
		}),
	),
});

export const sessionParamsSchema = z.object({ sessionId: sessionIdSchema });

export type SessionLabelRequest = z.input<typeof sessionLabelRequestSchema>;

// A name for the session, or null to take it away; blanks around it are dropped.
export const sessionLabelRequestSchema = z.object({ label: z.string().trim().min(1).max(MAX_SESSION_LABEL_LENGTH).nullable() });

// The person's own security trail, newest first, a page at a time.
export const securityEventPageSchema = z.object({
	items: z.array(z.object({ id: auditEventIdSchema, action: auditActionSchema, occurredAt: z.iso.datetime() })),
	nextCursor: z.string().nullable(),
});
