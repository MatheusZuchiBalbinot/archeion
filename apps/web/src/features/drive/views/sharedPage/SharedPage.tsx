import { Link2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { listShared } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import PublicLinks from '@/features/links/publicLinks/PublicLinks';

import LocatedView from '../../LocatedView';
import SharedSummary from '../sharedSummary/SharedSummary';

const SOURCE = { queryKey: QUERY_KEYS.shared, fetchPage: listShared };

// The files the person shared by link, with how many links stop working soon, and below every public
// link of any kind; the public page of a link is `pages/share`.
export default function SharedPage(): ReactElement {
	const { t } = useTranslation();

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			extraColumns={['location', 'sharedUntil']}
			title={t('sharedView.title')}
			description={t('sharedView.description')}
			caption={t('sharedView.title')}
			source={SOURCE}
			empty={() => ({ icon: Link2, title: t('sharedView.empty'), text: t('sharedView.emptyHint') })}
			toolbar={<SharedSummary />}
			after={<PublicLinks />}
		/>
	);
}
