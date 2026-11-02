import { History, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { activityKindSchema, type ActivityKind, type DriveEvent } from '@archeion/shared';

import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import FacetSelect from '@/components/ui/FacetSelect/FacetSelect';
import type { SelectOption } from '@/components/ui/Select/Select';
import StateMessage from '@/components/ui/StateMessage/StateMessage';
import { groupByDay } from '@/domain/items/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNow } from '@/hooks/useNow';
import { formatDay } from '@/lib/formatDay';

import ActivityDay from '../ActivityDay/ActivityDay';
import { useActivityKind } from './useActivityKind';
import { useDriveActivity } from './useDriveActivity';

const CLEAR_ICON_SIZE = 14;

/**
 * What happened across the drive, day by day, newest first: the changes, who opened what (the
 * owner, or someone through a link) and the links themselves, all or one kind at a time. Items in
 * the trash are left out.
 */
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
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.library')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('activityPage.title')}
					</h1>
					<p className="page-desc">{t('activityPage.description')}</p>
				</div>
			</div>
			<div className="filter-bar">
				<FacetSelect
					label={t('activityPage.filters.kind')}
					value={kind}
					options={kindOptions}
					anyLabel={t('activityPage.filters.anyKind')}
					onChange={setKind}
				/>
				{kind !== null && (
					<button type="button" className="button button-quiet button-small filter-clear" onClick={() => setKind(null)}>
						{t('folders.filter.clear')}
						<X size={CLEAR_ICON_SIZE} aria-hidden="true" />
					</button>
				)}
			</div>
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
				<div className="activity-days">
					{days.map((day) => (
						<ActivityDay key={day.key} day={day} title={formatDay(day.date, now, locale)} actions={actions} />
					))}
					{activity.hasMore && (
						<div className="list-footer">
							<BusyButton className="button button-secondary" isBusy={activity.isLoadingMore} onClick={activity.loadMore}>
								{t('folders.loadMore')}
							</BusyButton>
						</div>
					)}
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
