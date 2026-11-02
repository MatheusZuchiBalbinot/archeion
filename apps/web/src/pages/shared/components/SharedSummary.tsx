import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Link2, SquareArrowOutUpRight, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { EXPIRING_SOON_DAYS } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getSharedSummary } from '@/api/viewsApi';
import { activityRoute } from '@/constants/routes';

type SummaryFigureProps = {
	readonly icon: LucideIcon;
	readonly tone: 'primary' | 'warning';
	readonly value: number;
	readonly label: string;
};

const ICON_SIZE = 18;
const LINK_ICON_SIZE = 14;

/**
 * Over the shared files: how many have a working link, how many stop working soon, and the way to
 * who opened them. Counted by the server over all of them, whatever page of the list is loaded.
 */
export default function SharedSummary(): ReactElement | null {
	const { t } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.sharedSummary, queryFn: getSharedSummary });

	if (data?.ok !== true || data.data.items === 0) {
		return null;
	}

	const { items, expiringSoon } = data.data;

	return (
		<div className="shared-summary">
			<ul className="shared-figures">
				<SummaryFigure icon={Link2} tone="primary" value={items} label={t('sharedView.summary.active', { count: items })} />
				<SummaryFigure
					icon={CalendarClock}
					tone="warning"
					value={expiringSoon}
					label={t('sharedView.summary.expiringSoon', { count: expiringSoon, days: EXPIRING_SOON_DAYS })}
				/>
			</ul>
			<Link className="button button-secondary shared-opened" to={activityRoute('access')}>
				<SquareArrowOutUpRight size={LINK_ICON_SIZE} aria-hidden="true" />
				{t('sharedView.summary.whoOpened')}
			</Link>
		</div>
	);
}

function SummaryFigure({ icon: Icon, tone, value, label }: SummaryFigureProps): ReactElement {
	return (
		<li className="shared-figure" data-tone={tone}>
			<span className="shared-figure-icon" aria-hidden="true">
				<Icon size={ICON_SIZE} />
			</span>
			<span className="shared-figure-value">{value}</span>
			<span className="shared-figure-label">{label}</span>
		</li>
	);
}
