import { useQuery } from '@tanstack/react-query';
import { Images, LibraryBig, PencilLine, Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CollectionDto } from '@archeion/shared';

import { listCollectionItems, listCollections } from '@/api/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import LocatedView from '@/components/drive/LocatedView/LocatedView';
import type { CollectionRef } from '@/components/nodes/useCollectionItemActions/useCollectionItemActions';
import IconButton from '@/components/ui/IconButton/IconButton';
import StateMessage from '@/components/ui/StateMessage/StateMessage';
import { ROUTES } from '@/constants/routes';

import CollectionDialogs, { type CollectionDialog } from '../CollectionDialogs/CollectionDialogs';

type CollectionViewProps = {
	readonly collectionId: string;
};

type CollectionActionsProps = {
	readonly collection: CollectionDto;
	readonly onOpen: (dialog: CollectionDialog) => void;
};

/**
 * One collection: its items from all over the drive in the person's order, each with where it is,
 * its own description, and the way to share it as an album, edit it or delete it, which never
 * touches the items.
 */
export default function CollectionView({ collectionId }: CollectionViewProps): ReactElement {
	const { t } = useTranslation();
	const [dialog, setDialog] = useState<CollectionDialog | null>(null);
	const collectionsQuery = useQuery({ queryKey: QUERY_KEYS.collections, queryFn: listCollections });
	const collections = collectionsQuery.data?.ok === true ? collectionsQuery.data.data.items : null;
	const collection = collections?.find((candidate) => candidate.id === collectionId) ?? null;
	const source = {
		queryKey: QUERY_KEYS.collectionItems(collectionId),
		fetchPage: (cursor: string | null) => listCollectionItems(collectionId, cursor),
	};

	// Loaded, and not among the owner's: gone, or never theirs.
	if (collections !== null && collection === null) {
		return (
			<StateMessage
				icon={LibraryBig}
				title={t('collections.notFound')}
				text={t('collections.notFoundHint')}
				link={{ to: ROUTES.home, label: t('notFound.backHome') }}
			/>
		);
	}

	const headerActions = collection === null ? null : <CollectionActions collection={collection} onOpen={setDialog} />;

	return (
		<>
			<LocatedView
				eyebrow={t('collections.navSection')}
				title={collection?.name ?? ''}
				description={collection?.description ?? t('collections.description')}
				caption={collection?.name ?? t('collections.navSection')}
				source={source}
				extraColumns={['location']}
				empty={{ icon: LibraryBig, title: t('collections.empty'), text: t('collections.emptyHint') }}
				headerActions={headerActions}
				collection={refOf(collection)}
			/>
			{dialog !== null && <CollectionDialogs dialog={dialog} onClose={() => setDialog(null)} />}
		</>
	);
}

function CollectionActions({ collection, onOpen }: CollectionActionsProps): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<IconButton label={t('albums.share')} icon={Images} onClick={() => onOpen({ type: 'album', collection })} />
			<IconButton label={t('collections.edit')} icon={PencilLine} onClick={() => onOpen({ type: 'edit', collection })} />
			<IconButton label={t('collections.delete')} icon={Trash2} onClick={() => onOpen({ type: 'delete', collection })} />
		</>
	);
}

// The collection's items act on it: taking one out, moving it, making it the cover.
function refOf(collection: CollectionDto | null): CollectionRef | undefined {
	if (collection === null) {
		return undefined;
	}

	return { id: collection.id, name: collection.name, coverId: collection.coverId };
}
