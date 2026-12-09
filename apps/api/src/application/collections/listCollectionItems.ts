import type { CollectionId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { readPage, type LocatedPage } from '../shared/locatedPage';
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
	readonly cursor: string | null;
	readonly limit: number;
};

export type ListCollectionItems = (input: ListCollectionItemsInput) => Promise<LocatedPage>;

// Each with the folder it is in; a collection of someone else is a 404.
export function buildListCollectionItems({ collections, views }: ListCollectionItemsDependencies): ListCollectionItems {
	return async function listCollectionItems(input: ListCollectionItemsInput): Promise<LocatedPage> {
		const collection = await collections.find(input.ownerId, input.collectionId);

		if (collection === null) {
			throw new NotFoundError('Collection not found');
		}

		const { ownerId, collectionId } = input;

		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeCollectionCursor,
			fetch: (after, limit) => views.listCollectionItems({ ownerId, collectionId, after, limit }),
			cursorOf: (last) => encodeCollectionCursor(last.sortKey),
		});
	};
}
