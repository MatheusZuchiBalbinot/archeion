import { History } from 'lucide-react';
import { type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DriveEvent } from '@archeion/shared';

import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import { formatDay } from '@/features/activity/activityPage/formatDay';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions } from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import { groupByDay } from '@/features/photos/dayGroups/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNow } from '@/hooks/useNow';
import { localeOf } from '@/lib/format/locale';

import ActivityDay from '../activityDay/ActivityDay';
import ActivityFilters from '../activityFilters/ActivityFilters';
import ActivityScopeBar from '../activityScopeBar/ActivityScopeBar';
import styles from './ActivityPage.module.css';
import { useActivityKind } from './useActivityKind';
import { useActivityScope } from './useActivityScope';
import { useDriveActivity } from './useDriveActivity';

export default function ActivityPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const { kind, setKind } = useActivityKind();
	const { scope, clear: clearScope } = useActivityScope();
	const activity = useDriveActivity(kind, scope);
	const now = useNow();
	const locale = localeOf(i18n);
	const events = activity.status === STATUS.ready ? activity.items : [];
	// No item menu here, so nothing asks for the details panel; a name opens its file or folder.
	const pageItems = uniqueNodesOf(events);
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: pageItems, claimsUnowned: true });
	const actions = useNodeActions({ openDialog, showDetails: () => undefined, items: pageItems });
	const days = groupByDay(events, eventDateOf);

	useDocumentTitle(t('activityPage.title'));

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader
					eyebrow={t('nav.sections.library')}
					title={t('activityPage.title')}
					description={t('activityPage.description')}
				/>
				{scope !== null && (
					<ActivityScopeBar scope={scope} itemName={events[0]?.item.node.name ?? null} onClear={clearScope} />
				)}
				<ActivityFilters kind={kind} onChange={setKind} />
				{activity.status === STATUS.loading && (
					<p role="status" className="page-desc">
						{t('folders.loading')}
					</p>
				)}
				{activity.status === STATUS.failed && (
					<StateMessage
						tone="alert"
						title={t('folders.loadFailed')}
						action={{ label: t('session.retry'), onClick: activity.retry }}
					/>
				)}
				{activity.status === STATUS.ready && events.length === 0 && kind === null && (
					<StateMessage icon={History} title={t('activityPage.empty')} text={t('activityPage.emptyHint')} />
				)}
				{activity.status === STATUS.ready && events.length === 0 && kind !== null && (
					<StateMessage
						icon={History}
						title={t('activityPage.emptyFiltered')}
						text={t('activityPage.emptyFilteredHint')}
						action={{ label: t('activityPage.filters.all'), onClick: () => setKind(null) }}
					/>
				)}
				{activity.status === STATUS.ready && (
					<div className={styles.activityDays}>
						{days.map((day) => (
							<ActivityDay key={day.key} day={day} title={formatDay(day.date, now, locale)} />
						))}
						{activity.hasMore && <LoadMoreFooter isLoading={activity.isLoadingMore} onLoadMore={activity.loadMore} />}
					</div>
				)}
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</>
		</NodeActionsContext>
	);
}

function eventDateOf(entry: DriveEvent): Date {
	return new Date(entry.event.at);
}

// Newest first: the preview walks their files.
function uniqueNodesOf(events: ReadonlyArray<DriveEvent>): ReadonlyArray<DriveEvent['item']['node']> {
	const byId = new Map(events.map((entry) => [entry.item.node.id, entry.item.node]));

	return [...byId.values()];
}
