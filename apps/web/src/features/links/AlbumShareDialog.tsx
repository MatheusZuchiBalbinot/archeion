import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AlbumLinkDto, CollectionId, CreateAlbumLinkRequest } from '@archeion/shared';

import { albumLinksQuery, createAlbumLink, revokeAlbumLink } from '@/api/links/albumsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { albumRoute } from '@/constants/archeion';

import type { LinkFormValues } from './linkForm/LinkForm';
import LinkDialog from './LinkDialog';
import type { LinkLifecycleOptions } from './useLinkLifecycle';

type AlbumShareDialogProps = {
	readonly collection: { readonly id: CollectionId; readonly name: string };
	readonly onClose: () => void;
};

export default function AlbumShareDialog({ collection, onClose }: AlbumShareDialogProps): ReactElement {
	const { t } = useTranslation();
	const links = useQuery(albumLinksQuery(collection.id));
	const lifecycle: LinkLifecycleOptions<AlbumLinkDto, CreateAlbumLinkRequest> = {
		create: (request) => createAlbumLink(collection.id, request),
		revoke: revokeAlbumLink,
		invalidates: [QUERY_KEYS.albumLinks(collection.id), QUERY_KEYS.activeLinks],
		routeOf: albumRoute,
		limitReachedText: t('albums.errors.limitReached'),
	};

	function requestOf(values: LinkFormValues): CreateAlbumLinkRequest {
		return { expiresInSeconds: values.expiresInSeconds, password: values.password };
	}

	return (
		<LinkDialog
			title={t('albums.dialog.title', { name: collection.name })}
			lead={t('albums.dialog.lead')}
			itemName={collection.name}
			links={queryStateOf(links)}
			lifecycle={lifecycle}
			limitLabel=""
			limits={[]}
			requestOf={requestOf}
			emptyText={t('albums.dialog.none')}
			usageOf={(link) => t('albums.dialog.opened', { count: link.accessCount })}
			revokeTextOf={(expiry) => t('albums.revokeText', { name: collection.name, date: expiry })}
			onClose={onClose}
		/>
	);
}
