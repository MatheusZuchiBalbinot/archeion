import { z } from 'zod';

import { auditEventIdSchema, type UserId } from '@archeion/shared';

import type { AuditLog, RecordedAuditEvent } from '../auth/ports';
import { cutPage, type Page } from '../shared/locatedPage';
import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';

export type ListSecurityEventsInput = {
	readonly ownerId: UserId;
	readonly cursor: string | null;
	readonly limit: number;
};

export type ListSecurityEvents = (input: ListSecurityEventsInput) => Promise<Page<RecordedAuditEvent>>;

const cursorPayloadSchema = z.tuple([auditEventIdSchema]);

/**
 * The person's own security trail, newest first, a page at a time.
 */
export function buildListSecurityEvents(auditLog: AuditLog): ListSecurityEvents {
	return async function listSecurityEvents(input: ListSecurityEventsInput): Promise<Page<RecordedAuditEvent>> {
		const beforeId = input.cursor === null ? null : decodeCursor(input.cursor, cursorPayloadSchema)[0];
		const events = await auditLog.listForActor(input.ownerId, beforeId, input.limit + 1);

		return cutPage(events, input.limit, (last) => encodeCursor([last.id]));
	};
}
