import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { usageQuery } from '@/api/account/sessionApi';
import { MAX_PERCENT_DIGITS, PERCENT, ROUTES } from '@/constants/archeion';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf, numberFormat } from '@/lib/format/locale';

import { sharesByCategory } from '../storageShares/storageShares';
import styles from './StorageMeter.module.css';

// From here on the space left is shown in amber: an upload may no longer fit.
const NEARLY_FULL_RATIO = 0.9;
const ONE_PERCENT = 0.01;

/**
 * The bar only draws what the words already say.
 */
export default function StorageMeter(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { data } = useQuery(usageQuery);
	const locale = localeOf(i18n);

	if (data?.ok !== true) {
		return null;
	}

	const usage = data.data;
	const shares = sharesByCategory(usage);
	const isNearlyFull = usage.usedBytes / usage.quotaBytes >= NEARLY_FULL_RATIO;
	const bytes = t('storage.bytes', {
		used: formatBytes(usage.usedBytes, locale),
		quota: formatBytes(usage.quotaBytes, locale),
	});
	const percentFormat = numberFormat(locale, { style: 'percent', maximumFractionDigits: MAX_PERCENT_DIGITS });
	const usedShare = shareLabelOf(usage.usedBytes / usage.quotaBytes, percentFormat, t);
	const action = t('storage.manage');

	return (
		<Link
			className="storage"
			to={ROUTES.storage}
			data-tooltip={action}
			data-nearly-full={isNearlyFull ? '' : undefined}
		>
			<span className={styles.storageHead}>
				<span>{t('storage.label')}</span>
				<span className={styles.storageShare}>{usedShare}</span>
			</span>
			<span className={styles.storageBar} aria-hidden="true">
				{shares.map((share) => (
					<span
						key={share.category}
						data-category={share.category}
						style={{ width: `${(share.bytes / usage.quotaBytes) * PERCENT}%` }}
					/>
				))}
				{/* The trash and the earlier versions take space too: drawn last, in a quiet tone. */}
				<span
					data-category="apart"
					style={{ width: `${((usage.trashBytes + usage.versionBytes) / usage.quotaBytes) * PERCENT}%` }}
				/>
			</span>
			<span className={styles.storageBytes}>{bytes}</span>
			{/* Where it leads, after what it shows, in its name: the tooltip says the same to the eye. */}
			<span className="visually-hidden">{action}</span>
		</Link>
	);
}

// Some space taken never reads as "0%": below one percent it says so.
function shareLabelOf(ratio: number, percentFormat: Intl.NumberFormat, t: TFunction): string {
	const isUnderOnePercent = ratio > 0 && ratio < ONE_PERCENT;

	return isUnderOnePercent
		? t('storage.underShare', { share: percentFormat.format(ONE_PERCENT) })
		: percentFormat.format(ratio);
}
