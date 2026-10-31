import { History } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DriveEvent } from '@archeion/shared';

import NodeDialogs from '@/components/drive/NodeDialogs';
import StateMessage from '@/components/drive/StateMessage';
import { useNodeActions, type NodeDialog } from '@/components/drive/useNodeActions';
import BusyButton from '@/components/ui/BusyButton';
import { groupByDay } from '@/domain/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNow } from '@/hooks/useNow';
import { formatDay } from '@/lib/formatDay';

import ActivityDay from './components/ActivityDay';
import { useDriveActivity } from './hooks/useDriveActivity';

/**
 * What happened across the drive (created, renamed, moved, restored, shared, a new version), day by
 * day, newest first. Items in the trash are left out.
 */
export default function ActivityPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const activity = useDriveActivity();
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
			{activity.status === 'loading' && (
				<p role="status" className="page-desc">
					{t('folders.loading')}
				</p>
			)}
			{activity.status === 'failed' && (
				<StateMessage tone="alert" title={t('folders.loadFailed')} action={{ label: t('session.retry'), onClick: activity.retry }} />
			)}
			{activity.status === 'ready' && events.length === 0 && (
				<StateMessage icon={History} title={t('activityPage.empty')} text={t('activityPage.emptyHint')} />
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
