import { useQuery } from '@tanstack/react-query';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { getNodeActivity } from '@/api/viewsApi';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import detailsStyles from '@/features/details/details.module.css';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import { describeEvent } from '../describeEvent/describeEvent';
import EventIcon from '../EventIcon';
import styles from './NodeActivityList.module.css';

type NodeActivityListProps = {
	readonly nodeId: string;
};

const EVENT_ICON_SIZE = 14;

/**
 * Under the `folders` query key: any change to the drive refreshes it.
 */
export default function NodeActivityList({ nodeId }: NodeActivityListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const now = useNow();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const query = useQuery({ queryKey: QUERY_KEYS.activity(nodeId), queryFn: () => getNodeActivity(nodeId) });
	const state = queryStateOf(query);

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.activity')}
			</h3>
			{state.status !== 'ready' && <InlineStatus state={state} />}
			{state.status === 'ready' && state.data.items.length === 0 && <p className={detailsStyles.detailsHint}>{t('details.noActivity')}</p>}
			{state.status === 'ready' && state.data.items.length > 0 && (
				<ol className={styles.activityList}>
					{state.data.items.map((event) => (
						<li key={`${event.kind}-${event.at}`} data-kind={event.kind}>
							<EventIcon kind={event.kind} size={EVENT_ICON_SIZE} />
							<span>{describeEvent(event, t)}</span>
							<time dateTime={event.at}>{formatRelativeDate(new Date(event.at), now, locale)}</time>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}
