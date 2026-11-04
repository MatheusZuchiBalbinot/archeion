import { useQuery } from '@tanstack/react-query';
import { Clock, CopyMinus, Files, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { STALE_FILE_DAYS, type StorageInsights } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/formatBytes';
import storageSectionStyles from '@/styles/storageSection.module.css';

import StorageAudit from '../storageAudit/StorageAudit';
import { sharesByCategory } from '../storageShares/storageShares';
import UsageDonut from '../usageDonut/UsageDonut';
import styles from './StorageOverview.module.css';

type StorageOverviewProps = {
	// Null while the page's figures load: the overview holds its place meanwhile.
	readonly insights: StorageInsights | null;
};

type StatTileProps = {
	readonly icon: LucideIcon;
	readonly tone: 'primary' | 'warning' | 'violet';
	readonly value: string;
	readonly label: string;
};

const TILE_ICON_SIZE = 17;
const MAX_PERCENT_DIGITS = 0;

/**
 * Until its figures arrive, empty cards of the same size stand in for it, so the lists under it do
 * not jump down when they do.
 */
export default function StorageOverview({ insights }: StorageOverviewProps): ReactElement {
	const { t, i18n } = useTranslation();
	const titleId = useId();
	const { data } = useQuery({ queryKey: QUERY_KEYS.usage, queryFn: getUsage });
	const locale = i18n.resolvedLanguage ?? i18n.language;

	if (data?.ok !== true || insights === null) {
		return <PendingOverview />;
	}

	const usage = data.data;
	const shares = sharesByCategory(usage);
	const filesBytes = shares.reduce((total, share) => total + share.bytes, 0);
	const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: MAX_PERCENT_DIGITS });
	const countFormat = new Intl.NumberFormat(locale);
	const { totals } = insights;

	return (
		<div className={styles.storageOverview}>
			<section className={cx('card', styles.storageUsage)} aria-labelledby={titleId}>
				<h2 id={titleId} className={storageSectionStyles.storageSectionTitle}>
					{t('storagePage.overview.title')}
				</h2>
				<div className={styles.storageUsageBody}>
					<div className={styles.storageDonut}>
						<UsageDonut shares={shares} totalBytes={filesBytes} />
						<p className={styles.storageDonutCenter}>
							<span className={styles.storageDonutValue}>{formatBytes(usage.usedBytes, locale)}</span>
							<span className={styles.storageDonutCaption}>
								{t('storagePage.overview.ofQuota', {
									share: percentFormat.format(usage.usedBytes / usage.quotaBytes),
									quota: formatBytes(usage.quotaBytes, locale),
								})}
							</span>
						</p>
					</div>
					{shares.length === 0 && <p className={storageSectionStyles.storageSectionDesc}>{t('storagePage.overview.noFiles')}</p>}
					{shares.length > 0 && (
						<ul className={styles.storageKinds}>
							{shares.map((share) => (
								<li key={share.category} data-category={share.category}>
									<span className={styles.storageKindName}>{t(`storage.categories.${share.category}`)}</span>
									<span className={styles.storageKindFiles}>{t('storagePage.overview.files', { count: share.files })}</span>
									<span className={styles.storageKindBytes}>{formatBytes(share.bytes, locale)}</span>
								</li>
							))}
						</ul>
					)}
				</div>
			</section>
			<ul className={cx('card', styles.storageStats)}>
				<StatTile
					icon={Files}
					tone="primary"
					value={countFormat.format(usage.itemCount)}
					label={t('storagePage.overview.items', { count: usage.itemCount, limit: countFormat.format(usage.itemLimit) })}
				/>
				<StatTile
					icon={CopyMinus}
					tone="violet"
					value={formatBytes(totals.copiesBytes, locale)}
					label={t('storagePage.overview.reclaimable', { count: totals.copiesFiles })}
				/>
				<StatTile
					icon={Clock}
					tone="warning"
					value={formatBytes(totals.staleBytes, locale)}
					label={t('storagePage.overview.stale', { count: totals.staleFiles, days: STALE_FILE_DAYS })}
				/>
			</ul>
			<StorageAudit />
		</div>
	);
}

function PendingOverview(): ReactElement {
	return (
		<div className={styles.storageOverview}>
			<div className={cx('card', styles.storageCardPending)} aria-hidden="true" />
			<div className={cx('card', styles.storageCardPending)} aria-hidden="true" />
			<StorageAudit />
		</div>
	);
}

function StatTile({ icon: Icon, tone, value, label }: StatTileProps): ReactElement {
	return (
		<li className={styles.storageStat} data-tone={tone}>
			<span className={styles.storageStatIcon} aria-hidden="true">
				<Icon size={TILE_ICON_SIZE} />
			</span>
			<span className={styles.storageStatText}>
				<span className={styles.storageStatValue}>{value}</span>
				<span className={styles.storageStatLabel}>{label}</span>
			</span>
		</li>
	);
}
