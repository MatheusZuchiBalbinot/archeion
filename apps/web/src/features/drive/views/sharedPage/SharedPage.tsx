import { Link2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_PAGE_SIZE } from '@archeion/shared';

import { listShared } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { LocatedNodesSource } from '@/features/items/data/useLocatedNodes';
import PublicLinks from '@/features/links/publicLinks/PublicLinks';

import LocatedView from '../../LocatedView';
import SharedSummary from '../sharedSummary/SharedSummary';
import { useViewType } from '../useViewType';
import { viewEmptyState } from '../viewEmptyState';
import ViewTypeFilterBar from '../ViewTypeFilterBar';

// The files the person shared by link, with how many links stop working soon, and below every public
// link of any kind; the public page of a link is `pages/share`.
export default function SharedPage(): ReactElement {
	const { t } = useTranslation();
	const viewType = useViewType();
	const { type } = viewType;
	const source: LocatedNodesSource = {
		queryKey: QUERY_KEYS.sharedList(type),
		fetchPage: (cursor) => listShared({ cursor, limit: DEFAULT_PAGE_SIZE, type }),
	};
	const toolbar = (
		<>
			<SharedSummary />
			<ViewTypeFilterBar view="shared" viewType={viewType} />
		</>
	);

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			extraColumns={['location', 'sharedUntil']}
			title={t('sharedView.title')}
			description={t('sharedView.description')}
			caption={t('sharedView.title')}
			source={source}
			empty={() => viewEmptyState(viewType, { icon: Link2, title: t('sharedView.empty'), text: t('sharedView.emptyHint') }, t)}
			toolbar={toolbar}
			after={<PublicLinks />}
		/>
	);
}
