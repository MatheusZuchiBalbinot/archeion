import { z } from 'zod';

import { nodeIdSchema, sortDirectionSchema, sortFieldSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';
import type { ChildrenOrder, ChildrenSortKey } from './nodeRepository';

const cursorPayloadSchema = z.tuple([sortFieldSchema, sortDirectionSchema, z.number().int(), z.string(), z.string(), nodeIdSchema]);

// It carries the order it was made for, so it cannot continue a listing sorted another way.
export function encodeChildrenCursor(order: ChildrenOrder, sortKey: ChildrenSortKey): string {
	return encodeCursor([order.field, order.direction, sortKey.kindOrder, sortKey.value, sortKey.nameKey, sortKey.id]);
}

export function decodeChildrenCursor(cursor: string, order: ChildrenOrder): ChildrenSortKey {
	const [field, direction, kindOrder, value, nameKey, id] = decodeCursor(cursor, cursorPayloadSchema);
	const isSameOrder = field === order.field && direction === order.direction;

	if (!isSameOrder) {
		throw new InvalidCursorError('The cursor belongs to another order');
	}

	return { kindOrder, value, nameKey, id };
}
