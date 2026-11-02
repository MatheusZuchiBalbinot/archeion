import type { ReactElement } from 'react';
import { useParams } from 'react-router';

import { collectionIdSchema } from '@archeion/shared';

import NotFoundPage from '@/pages/notFound/NotFoundPage/NotFoundPage';

import CollectionView from '../CollectionView/CollectionView';

// `/collections/:collectionId`: a malformed id is a missing page.
export default function CollectionPage(): ReactElement {
	const { collectionId } = useParams();
	const parsed = collectionIdSchema.safeParse(collectionId);

	if (!parsed.success) {
		return <NotFoundPage />;
	}

	// A new key per collection: opening another starts its view, and its dialogs, from scratch.
	return <CollectionView key={parsed.data} collectionId={parsed.data} />;
}
