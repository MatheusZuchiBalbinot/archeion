import type { TrashSort, UserId } from '@archeion/shared';

import { readPage, type PageRequest } from '../shared/locatedPage';
import { decodeTrashCursor, encodeTrashCursor } from './trashCursor';
import type { ListedTrashBatch, TrashCursor, TrashRepository } from './trashRepository';

export type ListTrashInput = {
	readonly ownerId: UserId;
	// Part of the name of what was trashed, or null for all.
	readonly text: string | null;
	readonly sort: TrashSort;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type TrashListing = {
	readonly items: ReadonlyArray<ListedTrashBatch>;
	readonly nextCursor: string | null;
};

export type ListTrash = (input: ListTrashInput) => Promise<TrashListing>;

export function buildListTrash(trash: TrashRepository): ListTrash {
	return async function listTrash(input: ListTrashInput): Promise<TrashListing> {
		const { ownerId, text, sort } = input;
		const request: PageRequest<ListedTrashBatch, TrashCursor> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: (cursor) => decodeTrashCursor(cursor, sort),
			fetch: (after, limit) => trash.listBatches({ ownerId, text, sort, after, limit }),
			cursorOf: (last) => encodeTrashCursor(sort, { value: last.sortValue, id: last.id }),
		};

		return readPage(request);
	};
}
