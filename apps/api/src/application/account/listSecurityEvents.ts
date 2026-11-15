import { z } from 'zod';

import { auditEventIdSchema, type AuditEventId, type UserId } from '@archeion/shared';

import type { AuditLog, RecordedAuditEvent } from '../shared/auditLog';
import { readPage, type Page, type PageRequest } from '../shared/locatedPage';
import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';

export type ListSecurityEventsInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListSecurityEvents = (input: ListSecurityEventsInput) => Promise<Page<RecordedAuditEvent>>;

const cursorPayloadSchema = z.tuple([auditEventIdSchema]);

/**
 * The person's own security trail, newest first, a page at a time.
 */
export function buildListSecurityEvents(auditLog: AuditLog): ListSecurityEvents {
	return async function listSecurityEvents(input: ListSecurityEventsInput): Promise<Page<RecordedAuditEvent>> {
		const request: PageRequest<RecordedAuditEvent, AuditEventId> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: (cursor) => decodeCursor(cursor, cursorPayloadSchema)[0],
			fetch: (beforeId, limit) => auditLog.listForActor(input.ownerId, beforeId, limit),
			cursorOf: (last) => encodeCursor([last.id]),
		};

		return readPage(request);
	};
}
