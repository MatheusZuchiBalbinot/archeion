import { useQuery } from '@tanstack/react-query';
import { Clock, CopyMinus, Files, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { MAX_FILE_VERSIONS, STALE_FILE_DAYS, TRASH_SORT, type StorageInsights } from '@archeion/shared';

import { usageQuery } from '@/api/account/sessionApi';
import { ICON_SIZE, MAX_PERCENT_DIGITS, ROUTES, STORAGE_ANCHOR, TRASH_SORT_PARAM } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf, numberFormat } from '@/lib/format/locale';
import storageSectionStyles from '@/styles/modules/storageSection.module.css';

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
	// The section of the page that lists them, or null for a figure with no list.
	readonly anchorId: string | null;
};

type SpaceApartProps = {
	readonly trashBytes: number;
	readonly trashFiles: number;
	readonly versionBytes: number;
};

/**
 * Until its figures arrive, empty cards of the same size stand in for it, so the lists under it do not jump down when
 * they do.
 */
export default function StorageOverview({ insights }: StorageOverviewProps): ReactElement {
	const { t, i18n } = useTranslation();
	const titleId = useId();
	const { data } = useQuery(usageQuery);
	const locale = localeOf(i18n);

	if (data?.ok !== true || insights === null) {
		return <PendingOverview />;
	}

	const usage = data.data;
	const shares = sharesByCategory(usage);
	const filesBytes = shares.reduce((total, share) => total + share.bytes, 0);
	const percentFormat = numberFormat(locale, { style: 'percent', maximumFractionDigits: MAX_PERCENT_DIGITS });
	const countFormat = numberFormat(locale, {});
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
					<div className={styles.storageLegend}>
						{shares.length === 0 && (
							<p className={storageSectionStyles.storageSectionDesc}>{t('storagePage.overview.noFiles')}</p>
						)}
						{shares.length > 0 && (
							<ul className={styles.storageKinds}>
								{shares.map((share) => (
									<li key={share.category} data-category={share.category}>
										<span className={styles.storageKindName}>{t(`storage.categories.${share.category}`)}</span>
										<span className={styles.storageKindFiles}>
											{t('storagePage.overview.files', { count: share.files })}
										</span>
										<span className={styles.storageKindBytes}>{formatBytes(share.bytes, locale)}</span>
									</li>
								))}
							</ul>
						)}
						<SpaceApart trashBytes={usage.trashBytes} trashFiles={usage.trashFiles} versionBytes={usage.versionBytes} />
					</div>
				</div>
			</section>
			<ul className={cx('card', styles.storageStats)}>
				<StatTile
					icon={Files}
					tone="primary"
					value={countFormat.format(usage.itemCount)}
					label={t('storagePage.overview.items', {
						count: usage.itemCount,
						limit: countFormat.format(usage.itemLimit),
					})}
					anchorId={null}
				/>
				<StatTile
					icon={CopyMinus}
					tone="violet"
					value={formatBytes(totals.copiesBytes, locale)}
					label={t('storagePage.overview.reclaimable', { count: totals.copiesFiles })}
					anchorId={STORAGE_ANCHOR.copies}
				/>
				<StatTile
					icon={Clock}
					tone="warning"
					value={formatBytes(totals.staleBytes, locale)}
					label={t('storagePage.overview.stale', { count: totals.staleFiles, days: STALE_FILE_DAYS })}
					anchorId={STORAGE_ANCHOR.stale}
				/>
			</ul>
			<StorageAudit />
		</div>
	);
}

// What counts in the space without being in the drive: the trash (emptied from its page, largest
// first there) and the earlier versions (each file's own, in its Versions).
function SpaceApart({ trashBytes, trashFiles, versionBytes }: SpaceApartProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);

	if (trashBytes === 0 && versionBytes === 0) {
		return null;
	}

	return (
		<ul className={styles.storageApart} aria-label={t('storagePage.overview.apart')}>
			{trashBytes > 0 && (
				<li>
					<span className={styles.storageKindName}>{t('storagePage.overview.trash', { count: trashFiles })}</span>
					<span className={styles.storageKindBytes}>{formatBytes(trashBytes, locale)}</span>
					<Link className={styles.storageApartAction} to={`${ROUTES.trash}?${TRASH_SORT_PARAM}=${TRASH_SORT.largest}`}>
						{t('storagePage.overview.toTrash')}
					</Link>
				</li>
			)}
			{versionBytes > 0 && (
				<li>
					<span className={styles.storageKindName}>{t('storagePage.overview.versions')}</span>
					<span className={styles.storageKindBytes}>{formatBytes(versionBytes, locale)}</span>
					<span className={styles.storageApartHint}>
						{t('storagePage.overview.versionsHint', { count: MAX_FILE_VERSIONS })}
					</span>
				</li>
			)}
		</ul>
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

function StatTile({ icon: Icon, tone, value, label, anchorId }: StatTileProps): ReactElement {
	const content = (
		<>
			<span className={styles.storageStatIcon} aria-hidden="true">
				<Icon size={ICON_SIZE.mdPlus} />
			</span>
			<span className={styles.storageStatText}>
				<span className={styles.storageStatValue}>{value}</span>
				<span className={styles.storageStatLabel}>{label}</span>
			</span>
		</>
	);

	return (
		<li className={styles.storageStat} data-tone={tone}>
			{anchorId === null ? (
				content
			) : (
				<a className={styles.storageStatLink} href={`#${anchorId}`} onClick={() => focusSection(anchorId)}>
					{content}
				</a>
			)}
		</li>
	);
}

// The link scrolls there; the focus follows, so the keyboard carries on from the section.
function focusSection(anchorId: string): void {
	document.getElementById(anchorId)?.focus({ preventScroll: true });
}
