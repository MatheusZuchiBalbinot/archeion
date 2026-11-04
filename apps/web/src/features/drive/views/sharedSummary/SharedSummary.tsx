import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Link2, SquareArrowOutUpRight, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { EXPIRING_SOON_DAYS } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getSharedSummary } from '@/api/viewsApi';
import { activityRoute } from '@/constants/routes';
import { cx } from '@/lib/cx';

import styles from './SharedSummary.module.css';

type SummaryFigureProps = {
	readonly icon: LucideIcon;
	readonly tone: 'primary' | 'warning';
	readonly value: number;
	readonly label: string;
};

const ICON_SIZE = 18;
const LINK_ICON_SIZE = 14;

/**
 * Counted by the server over all of them, whatever page of the list is loaded.
 */
export default function SharedSummary(): ReactElement | null {
	const { t } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.sharedSummary, queryFn: getSharedSummary });

	if (data?.ok !== true || data.data.items === 0) {
		return null;
	}

	const { items, expiringSoon } = data.data;

	return (
		<div className={styles.sharedSummary}>
			<ul className={styles.sharedFigures}>
				<SummaryFigure icon={Link2} tone="primary" value={items} label={t('sharedView.summary.active', { count: items })} />
				<SummaryFigure
					icon={CalendarClock}
					tone="warning"
					value={expiringSoon}
					label={t('sharedView.summary.expiringSoon', { count: expiringSoon, days: EXPIRING_SOON_DAYS })}
				/>
			</ul>
			<Link className={cx('button button-secondary', styles.sharedOpened)} to={activityRoute('access')}>
				<SquareArrowOutUpRight size={LINK_ICON_SIZE} aria-hidden="true" />
				{t('sharedView.summary.whoOpened')}
			</Link>
		</div>
	);
}

function SummaryFigure({ icon: Icon, tone, value, label }: SummaryFigureProps): ReactElement {
	return (
		<li className={styles.sharedFigure} data-tone={tone}>
			<span className={styles.sharedFigureIcon} aria-hidden="true">
				<Icon size={ICON_SIZE} />
			</span>
			<span className={styles.sharedFigureValue}>{value}</span>
			<span className={styles.sharedFigureLabel}>{label}</span>
		</li>
	);
}
