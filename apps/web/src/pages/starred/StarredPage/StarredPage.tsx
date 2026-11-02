import { Star } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { listStarred } from '@/api/viewsApi';
import LocatedView from '@/components/drive/LocatedView/LocatedView';

const SOURCE = { queryKey: QUERY_KEYS.starred, fetchPage: listStarred };

export default function StarredPage(): ReactElement {
	const { t } = useTranslation();

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			extraColumns={['location']}
			title={t('favorites.title')}
			description={t('favorites.description')}
			caption={t('favorites.title')}
			source={SOURCE}
			empty={{ icon: Star, title: t('favorites.empty'), text: t('favorites.emptyHint') }}
		/>
	);
}
