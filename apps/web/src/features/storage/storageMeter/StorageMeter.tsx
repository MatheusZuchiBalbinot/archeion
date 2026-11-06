import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { usageQuery } from '@/api/account/sessionApi';
import { useDismissibleTooltip } from '@/components/ui/useDismissibleTooltip';
import { MAX_PERCENT_DIGITS, PERCENT, ROUTES } from '@/constants/archeion';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';

import { sharesByCategory } from '../storageShares/storageShares';
import styles from './StorageMeter.module.css';

// From here on the space left is shown in amber: an upload may no longer fit.
const NEARLY_FULL_RATIO = 0.9;

/**
 * The bar only draws what the words already say.
 */
export default function StorageMeter(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { data } = useQuery(usageQuery);
	const tooltipProps = useDismissibleTooltip();
	const locale = localeOf(i18n);

	if (data?.ok !== true) {
		return null;
	}

	const usage = data.data;
	const shares = sharesByCategory(usage);
	const isNearlyFull = usage.usedBytes / usage.quotaBytes >= NEARLY_FULL_RATIO;
	const bytes = t('storage.bytes', { used: formatBytes(usage.usedBytes, locale), quota: formatBytes(usage.quotaBytes, locale) });
	const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: MAX_PERCENT_DIGITS });
	const usedShare = percentFormat.format(usage.usedBytes / usage.quotaBytes);
	const action = t('storage.manage');

	return (
		<Link className="storage" to={ROUTES.storage} data-tooltip={action} data-nearly-full={isNearlyFull ? '' : undefined} {...tooltipProps}>
			<span className={styles.storageHead}>
				<span>{t('storage.label')}</span>
				<span className={styles.storageShare}>{usedShare}</span>
			</span>
			<span className={styles.storageBar} aria-hidden="true">
				{shares.map((share) => (
					<span key={share.category} data-category={share.category} style={{ width: `${(share.bytes / usage.quotaBytes) * PERCENT}%` }} />
				))}
			</span>
			<span className={styles.storageBytes}>{bytes}</span>
			{/* Where it leads, after what it shows, in its name: the tooltip says the same to the eye. */}
			<span className="visually-hidden">{action}</span>
		</Link>
	);
}
