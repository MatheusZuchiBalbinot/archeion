import { History } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { ACTIVITY_KIND_EVENTS, activityKindSchema, type ActivityFilter, type DriveEvent } from '@archeion/shared';

import FacetSelect from '@/components/ui/FacetSelect';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import FilterBar from '@/components/ui/filterBar/FilterBar';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import type { SelectOption } from '@/components/ui/select/Select';
import { STATUS } from '@/constants/archeion';
import NodeDialogs from '@/features/itemDialogs/NodeDialogs';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions, type NodeDialog } from '@/features/items/useNodeActions/useNodeActions';
import { groupByDay } from '@/features/photos/dayGroups/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNow } from '@/hooks/useNow';
import { formatDay } from '@/lib/formatDay';
import { localeOf } from '@/lib/locale';

import ActivityDay from '../activityDay/ActivityDay';
import styles from './ActivityPage.module.css';
import { useActivityKind } from './useActivityKind';
import { useDriveActivity } from './useDriveActivity';

export default function ActivityPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const { kind, setKind } = useActivityKind();
	const activity = useDriveActivity(kind);
	// Each group, then its kinds of event: the whole group or one kind of it.
	const kindOptions: ReadonlyArray<SelectOption<ActivityFilter>> = activityKindSchema.options.flatMap((group) => [
		{ value: group, label: t(`activityPage.filters.${group}`) },
		...ACTIVITY_KIND_EVENTS[group].map((event) => ({ value: event, label: t(`activityPage.filters.events.${event}`), isNested: true })),
	]);
	const now = useNow();
	const locale = localeOf(i18n);
	const events = activity.status === STATUS.ready ? activity.events : [];
	// No item menu here, so nothing asks for the details panel; a name opens its file or folder.
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: uniqueNodesOf(events) });
	const days = groupByDay(events, eventDateOf);

	useDocumentTitle(t('activityPage.title'));

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader eyebrow={t('nav.sections.library')} title={t('activityPage.title')} description={t('activityPage.description')} />
				<FilterBar onClear={kind !== null ? () => setKind(null) : null}>
					<FacetSelect
						label={t('activityPage.filters.kind')}
						value={kind}
						options={kindOptions}
						anyLabel={t('activityPage.filters.anyKind')}
						onChange={setKind}
					/>
				</FilterBar>
				{activity.status === STATUS.loading && (
					<p role="status" className="page-desc">
						{t('folders.loading')}
					</p>
				)}
				{activity.status === STATUS.failed && (
					<StateMessage tone="alert" title={t('folders.loadFailed')} action={{ label: t('session.retry'), onClick: activity.retry }} />
				)}
				{activity.status === STATUS.ready && events.length === 0 && kind === null && (
					<StateMessage icon={History} title={t('activityPage.empty')} text={t('activityPage.emptyHint')} />
				)}
				{activity.status === STATUS.ready && events.length === 0 && kind !== null && (
					<StateMessage icon={History} title={t('activityPage.emptyFiltered')} text={t('activityPage.emptyFilteredHint')} />
				)}
				{activity.status === STATUS.ready && (
					<div className={styles.activityDays}>
						{days.map((day) => (
							<ActivityDay key={day.key} day={day} title={formatDay(day.date, now, locale)} />
						))}
						{activity.hasMore && <LoadMoreFooter isLoading={activity.isLoadingMore} onLoadMore={activity.loadMore} />}
					</div>
				)}
				<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
			</>
		</NodeActionsContext>
	);
}

function eventDateOf(entry: DriveEvent): Date {
	return new Date(entry.event.at);
}

// The items of the page once each, newest first: the preview walks their files.
function uniqueNodesOf(events: ReadonlyArray<DriveEvent>): ReadonlyArray<DriveEvent['item']['node']> {
	const byId = new Map(events.map((entry) => [entry.item.node.id, entry.item.node]));

	return [...byId.values()];
}
