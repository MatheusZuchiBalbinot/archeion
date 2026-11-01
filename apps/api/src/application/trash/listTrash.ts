import type { UserId } from '@archeion/shared';

import { decodeTrashCursor, encodeTrashCursor } from './trashCursor';
import type { ListedTrashBatch, TrashRepository } from './trashRepository';

export type ListTrashInput = {
	readonly ownerId: UserId;
	// Part of the name of what was trashed, or null for all.
	readonly text: string | null;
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
		const after = input.cursor === undefined ? null : decodeTrashCursor(input.cursor);
		// One extra row tells whether another page exists without a count query.
		const batches = await trash.listBatches({ ownerId: input.ownerId, text: input.text, after, limit: input.limit + 1 });
		const items = batches.slice(0, input.limit);
		const last = items.at(-1);
		const hasNextPage = batches.length > input.limit && last !== undefined;
		const nextCursor = hasNextPage ? encodeTrashCursor({ trashedAt: last.trashedAt, id: last.id }) : null;

		return { items, nextCursor };
	};
}
