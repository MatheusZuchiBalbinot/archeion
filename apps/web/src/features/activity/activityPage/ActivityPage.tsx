import { History } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { activityKindSchema, type ActivityKind, type DriveEvent } from '@archeion/shared';

import FacetSelect from '@/components/ui/FacetSelect';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import FilterBar from '@/components/ui/filterBar/FilterBar';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import type { SelectOption } from '@/components/ui/select/Select';
import NodeDialogs from '@/features/itemDialogs/NodeDialogs';
import { useNodeActions, type NodeDialog } from '@/features/items/useNodeActions/useNodeActions';
import { groupByDay } from '@/features/photos/domain/dayGroups/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNow } from '@/hooks/useNow';
import { formatDay } from '@/lib/formatDay';

import ActivityDay from '../activityDay/ActivityDay';
import styles from './ActivityPage.module.css';
import { useActivityKind } from './useActivityKind';
import { useDriveActivity } from './useDriveActivity';

export default function ActivityPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const { kind, setKind } = useActivityKind();
	const activity = useDriveActivity(kind);
	const kindOptions: ReadonlyArray<SelectOption<ActivityKind>> = activityKindSchema.options.map((option) => ({
		value: option,
		label: t(`activityPage.filters.${option}`),
	}));
	const now = useNow();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const events = activity.status === 'ready' ? activity.events : [];
	// No item menu here, so nothing asks for the details panel; a name opens its file or folder.
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: uniqueNodesOf(events) });
	const days = groupByDay(events, eventDateOf);

	useDocumentTitle(t('activityPage.title'));

	return (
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
			{activity.status === 'loading' && (
				<p role="status" className="page-desc">
					{t('folders.loading')}
				</p>
			)}
			{activity.status === 'failed' && (
				<StateMessage tone="alert" title={t('folders.loadFailed')} action={{ label: t('session.retry'), onClick: activity.retry }} />
			)}
			{activity.status === 'ready' && events.length === 0 && kind === null && (
				<StateMessage icon={History} title={t('activityPage.empty')} text={t('activityPage.emptyHint')} />
			)}
			{activity.status === 'ready' && events.length === 0 && kind !== null && (
				<StateMessage icon={History} title={t('activityPage.emptyFiltered')} text={t('activityPage.emptyFilteredHint')} />
			)}
			{activity.status === 'ready' && (
				<div className={styles.activityDays}>
					{days.map((day) => (
						<ActivityDay key={day.key} day={day} title={formatDay(day.date, now, locale)} actions={actions} />
					))}
					{activity.hasMore && <LoadMoreFooter isLoading={activity.isLoadingMore} onLoadMore={activity.loadMore} />}
				</div>
			)}
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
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
