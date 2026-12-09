import { Star } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_PAGE_SIZE } from '@archeion/shared';

import { listStarred } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { LocatedNodesSource } from '@/features/items/data/useLocatedNodes';

import LocatedView from '../../LocatedView';
import { useViewType } from '../useViewType';
import { viewEmptyState } from '../viewEmptyState';
import ViewTypeFilterBar from '../ViewTypeFilterBar';

export default function StarredPage(): ReactElement {
	const { t } = useTranslation();
	const viewType = useViewType();
	const { type } = viewType;
	const source: LocatedNodesSource = {
		queryKey: QUERY_KEYS.starred(type),
		fetchPage: (cursor) => listStarred({ cursor, limit: DEFAULT_PAGE_SIZE, type }),
	};

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			extraColumns={['location']}
			title={t('favorites.title')}
			description={t('favorites.description')}
			caption={t('favorites.title')}
			source={source}
			toolbar={<ViewTypeFilterBar view="starred" viewType={viewType} />}
			empty={() =>
				viewEmptyState(viewType, { icon: Star, title: t('favorites.empty'), text: t('favorites.emptyHint') }, t)
			}
		/>
	);
}
