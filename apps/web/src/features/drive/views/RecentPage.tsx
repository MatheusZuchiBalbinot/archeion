import { Clock } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_PAGE_SIZE } from '@archeion/shared';

import { listRecent } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { LocatedNodesSource } from '@/features/items/data/useLocatedNodes';

import LocatedView from '../LocatedView';
import { useViewType } from './useViewType';
import { viewEmptyState } from './viewEmptyState';
import ViewTypeFilterBar from './ViewTypeFilterBar';

export default function RecentPage(): ReactElement {
	const { t } = useTranslation();
	const viewType = useViewType();
	const { type } = viewType;
	const source: LocatedNodesSource = {
		queryKey: QUERY_KEYS.recentList(type),
		fetchPage: (cursor) => listRecent({ cursor, limit: DEFAULT_PAGE_SIZE, type }),
	};

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			extraColumns={['location']}
			title={t('recent.title')}
			description={t('recent.description')}
			caption={t('recent.title')}
			source={source}
			toolbar={<ViewTypeFilterBar view="recent" viewType={viewType} />}
			empty={() => viewEmptyState(viewType, { icon: Clock, title: t('recent.empty'), text: t('recent.emptyHint') }, t)}
		/>
	);
}
