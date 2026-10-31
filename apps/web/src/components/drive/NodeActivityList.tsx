import { useQuery } from '@tanstack/react-query';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getNodeActivity } from '@/api/viewsApi';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import { describeEvent } from './describeEvent';

type NodeActivityListProps = {
	readonly nodeId: string;
};

/**
 * What happened to an item lately, newest first, in the details panel. Under the `folders` query
 * key: any change to the drive refreshes it.
 */
export default function NodeActivityList({ nodeId }: NodeActivityListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const now = useNow();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const { data } = useQuery({ queryKey: QUERY_KEYS.activity(nodeId), queryFn: () => getNodeActivity(nodeId) });
	const events = data?.ok === true ? data.data.items : [];

	return (
		<section className="details-sharing" aria-labelledby={headingId}>
			<h3 id={headingId} className="details-subtitle">
				{t('details.activity')}
			</h3>
			{events.length === 0 ? (
				<p className="details-hint">{t('details.noActivity')}</p>
			) : (
				<ol className="activity-list">
					{events.map((event) => (
						<li key={`${event.kind}-${event.at}`}>
							<span>{describeEvent(event, t)}</span>
							<time dateTime={event.at}>{formatRelativeDate(new Date(event.at), now, locale)}</time>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}
