import { Clock } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_PAGE_SIZE } from '@archeion/shared';

import { listRecent } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';

import LocatedView from '../LocatedView';

const SOURCE = { queryKey: QUERY_KEYS.recent(DEFAULT_PAGE_SIZE), fetchPage: (cursor: string | null) => listRecent(cursor, DEFAULT_PAGE_SIZE) };

export default function RecentPage(): ReactElement {
	const { t } = useTranslation();

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			extraColumns={['location']}
			title={t('recent.title')}
			description={t('recent.description')}
			caption={t('recent.title')}
			source={SOURCE}
			empty={() => ({ icon: Clock, title: t('recent.empty'), text: t('recent.emptyHint') })}
		/>
	);
}
