import { useQuery } from '@tanstack/react-query';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeId } from '@archeion/shared';

import { nodeActivityQuery } from '@/api/drive/viewsApi';
import { queryStateOf } from '@/api/queryState';
import QueryList from '@/components/ui/feedback/QueryList';
import { ICON_SIZE } from '@/constants/archeion';
import detailsStyles from '@/features/details/details.module.css';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/format/formatRelativeDate';
import { localeOf } from '@/lib/format/locale';

import { describeEvent } from '../describeEvent/describeEvent';
import EventIcon from '../EventIcon';
import styles from './NodeActivityList.module.css';

type NodeActivityListProps = {
	readonly nodeId: NodeId;
};

/** Under the `folders` query key: any change to the drive refreshes it. */
export default function NodeActivityList({ nodeId }: NodeActivityListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const now = useNow();
	const locale = localeOf(i18n);
	const query = useQuery(nodeActivityQuery(nodeId));
	const state = queryStateOf(query);

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.activity')}
			</h3>
			<QueryList state={state} empty={<p className={detailsStyles.detailsHint}>{t('details.noActivity')}</p>}>
				{(events) => (
					<ol className={styles.activityList}>
						{events.map((event) => (
							<li key={`${event.kind}-${event.at}`} data-kind={event.kind}>
								<EventIcon kind={event.kind} size={ICON_SIZE.sm} />
								<span>{describeEvent(event, t)}</span>
								<time dateTime={event.at}>{formatRelativeDate(new Date(event.at), now, locale)}</time>
							</li>
						))}
					</ol>
				)}
			</QueryList>
		</section>
	);
}
