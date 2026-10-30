import { Link2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { listShared } from '@/api/viewsApi';
import LocatedView from '@/components/drive/LocatedView';

const SOURCE = { queryKey: QUERY_KEYS.shared, fetchPage: listShared };

// The files the person shared by link; the public page of a link is `pages/share`.
export default function SharedPage(): ReactElement {
	const { t } = useTranslation();

	return (
		<LocatedView
			eyebrow={t('nav.sections.sharing')}
			extraColumns={['location', 'sharedUntil']}
			title={t('sharedView.title')}
			description={t('sharedView.description')}
			caption={t('sharedView.title')}
			source={SOURCE}
			empty={{ icon: Link2, title: t('sharedView.empty'), text: t('sharedView.emptyHint') }}
		/>
	);
}
