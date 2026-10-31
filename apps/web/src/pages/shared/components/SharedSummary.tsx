import { CalendarClock, Link2, SquareArrowOutUpRight, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { activityRoute } from '@/app/routes';
import { EXPIRING_SOON_DAYS, isExpiringSoon } from '@/domain/shareExpiry';
import { useLocatedNodes, type LocatedNodesSource } from '@/hooks/useLocatedNodes';
import { useNow } from '@/hooks/useNow';

type SharedSummaryProps = {
	// The page's own list: the same query, so nothing is asked twice.
	readonly source: LocatedNodesSource;
};

type SummaryFigureProps = {
	readonly icon: LucideIcon;
	readonly tone: 'primary' | 'warning';
	readonly value: string;
	readonly label: string;
};

const ICON_SIZE = 18;
const LINK_ICON_SIZE = 14;

/**
 * Over the shared files: how many have a working link, how many stop working soon, and the way to
 * who opened them. Counts what is loaded; a "+" says more pages are left.
 */
export default function SharedSummary({ source }: SharedSummaryProps): ReactElement | null {
	const { t } = useTranslation();
	const located = useLocatedNodes(source);
	const now = useNow();

	if (located.status !== 'ready' || located.items.length === 0) {
		return null;
	}

	const more = located.hasMore ? '+' : '';
	const expiringSoon = located.items.filter((item) => item.sharedUntil !== null && isExpiringSoon(new Date(item.sharedUntil), now)).length;

	return (
		<div className="shared-summary">
			<ul className="shared-figures">
				<SummaryFigure
					icon={Link2}
					tone="primary"
					value={`${String(located.items.length)}${more}`}
					label={t('sharedView.summary.active', { count: located.items.length })}
				/>
				<SummaryFigure
					icon={CalendarClock}
					tone="warning"
					value={String(expiringSoon)}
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
