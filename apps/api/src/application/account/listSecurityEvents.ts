import { z } from 'zod';

import { auditEventIdSchema, type UserId } from '@archeion/shared';

import type { AuditLog, RecordedAuditEvent } from '../shared/auditLog';
import { readPage, type Page } from '../shared/locatedPage';
import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';

export type ListSecurityEventsInput = {
	readonly ownerId: UserId;
	readonly cursor: string | null;
	readonly limit: number;
};

export type ListSecurityEvents = (input: ListSecurityEventsInput) => Promise<Page<RecordedAuditEvent>>;

const cursorPayloadSchema = z.tuple([auditEventIdSchema]);

export function buildListSecurityEvents(auditLog: AuditLog): ListSecurityEvents {
	return async function listSecurityEvents(input: ListSecurityEventsInput): Promise<Page<RecordedAuditEvent>> {
		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: (cursor) => decodeCursor(cursor, cursorPayloadSchema)[0],
			fetch: (beforeId, limit) => auditLog.listForActor(input.ownerId, beforeId, limit),
			cursorOf: (last) => encodeCursor([last.id]),
		});
	};
}
