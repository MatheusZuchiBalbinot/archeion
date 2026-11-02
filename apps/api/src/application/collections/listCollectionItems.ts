import type { CollectionId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
import { decodeCollectionCursor, encodeCollectionCursor } from './collectionCursor';
import type { CollectionReads } from './collectionReads';
import type { CollectionRepository } from './collectionRepository';

export type ListCollectionItemsDependencies = {
	readonly collections: CollectionRepository;
	readonly views: CollectionReads;
};

export type ListCollectionItemsInput = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListCollectionItems = (input: ListCollectionItemsInput) => Promise<LocatedPage>;

// The items of one collection in the person's order, each with the folder it is in; a collection of
// someone else is a 404.
export function buildListCollectionItems({ collections, views }: ListCollectionItemsDependencies): ListCollectionItems {
	return async function listCollectionItems(input: ListCollectionItemsInput): Promise<LocatedPage> {
		const collection = await collections.find(input.ownerId, input.collectionId);

		if (collection === null) {
			throw new NotFoundError('Collection not found');
		}

		const after = input.cursor === undefined ? null : decodeCollectionCursor(input.cursor);
		const query = { ownerId: input.ownerId, collectionId: input.collectionId, after, limit: input.limit + 1 };
		const entries = await views.listCollectionItems(query);

		return toLocatedPage(entries, input.limit, encodeCollectionCursor);
	};
}
