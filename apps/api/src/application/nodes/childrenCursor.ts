import { z } from 'zod';

import { nodeIdSchema, sortDirectionSchema, sortFieldSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { ChildrenOrder, ChildrenSortKey } from './nodeRepository';

const cursorPayloadSchema = z.tuple([sortFieldSchema, sortDirectionSchema, z.number().int(), z.string(), z.string(), nodeIdSchema]);

/**
 * An opaque cursor for the next page of a folder's listing. It carries the order it was made for,
 * so it cannot continue a listing sorted another way.
 */
export function encodeChildrenCursor(order: ChildrenOrder, sortKey: ChildrenSortKey): string {
	const payload = JSON.stringify([order.field, order.direction, sortKey.kindOrder, sortKey.value, sortKey.nameKey, sortKey.id]);

	return Buffer.from(payload, 'utf8').toString('base64url');
}

/**
 * Reads a cursor back for the same order. Throws InvalidCursorError for anything this API did not
 * produce, or produced for another order.
 */
export function decodeChildrenCursor(cursor: string, order: ChildrenOrder): ChildrenSortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [field, direction, kindOrder, value, nameKey, id] = parsed.data;
	const isSameOrder = field === order.field && direction === order.direction;

	if (!isSameOrder) {
		throw new InvalidCursorError('The cursor belongs to another order');
	}

	return { kindOrder, value, nameKey, id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
