import type { CollectionId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { LocatedEntry } from '../shared/located';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import { decodeCollectionCursor, encodeCollectionCursor } from './collectionCursor';
import type { CollectionReads, CollectionSortKey } from './collectionReads';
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

		const { ownerId, collectionId } = input;
		const request: PageRequest<LocatedEntry<CollectionSortKey>, CollectionSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeCollectionCursor,
			fetch: (after, limit) => views.listCollectionItems({ ownerId, collectionId, after, limit }),
			cursorOf: (last) => encodeCollectionCursor(last.sortKey),
		};

		return readPage(request);
	};
}
