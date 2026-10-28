import type { UserId } from '@archeion/shared';

import { decodeTrashCursor, encodeTrashCursor } from './trashCursor';
import type { TrashBatch, TrashRepository } from './trashRepository';

export type ListTrashInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type TrashListing = {
	readonly items: ReadonlyArray<TrashBatch>;
	readonly nextCursor: string | null;
};

export type ListTrash = (input: ListTrashInput) => Promise<TrashListing>;

export function buildListTrash(trash: TrashRepository): ListTrash {
	return async function listTrash(input: ListTrashInput): Promise<TrashListing> {
		const after = input.cursor === undefined ? null : decodeTrashCursor(input.cursor);
		// One extra row tells whether another page exists without a count query.
		const batches = await trash.listBatches({ ownerId: input.ownerId, after, limit: input.limit + 1 });
		const items = batches.slice(0, input.limit);
		const last = items.at(-1);
		const hasNextPage = batches.length > input.limit && last !== undefined;
		const nextCursor = hasNextPage ? encodeTrashCursor({ trashedAt: last.trashedAt, id: last.id }) : null;

		return { items, nextCursor };
	};
}
