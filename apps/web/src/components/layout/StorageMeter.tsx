import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { fileCategoryOfContentType, type FileCategory, type UsageResponse } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';
import { ROUTES } from '@/app/routes';
import { formatBytes } from '@/lib/formatBytes';

type CategoryShare = {
	readonly category: FileCategory;
	readonly bytes: number;
};

// From here on the space left is shown in amber: an upload may no longer fit.
const NEARLY_FULL_RATIO = 0.9;
const PERCENT = 100;
const MAX_PERCENT_DIGITS = 0;

/**
 * How much of the account's space is taken, and by what kind of file, in the colors of the file
 * icons. The bar only draws what the words already say.
 */
export default function StorageMeter(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.usage, queryFn: getUsage });
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const detailsId = useId();
	const titleId = useId();
	const [isShowingDetails, setIsShowingDetails] = useState(false);

	if (data?.ok !== true) {
		return null;
	}

	const usage = data.data;
	const shares = sharesByCategory(usage);
	const isNearlyFull = usage.usedBytes / usage.quotaBytes >= NEARLY_FULL_RATIO;
	const used = formatBytes(usage.usedBytes, locale);
	const quota = formatBytes(usage.quotaBytes, locale);
	const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: MAX_PERCENT_DIGITS });
	const usedShare = percentFormat.format(usage.usedBytes / usage.quotaBytes);

	return (
		<section className="storage" aria-labelledby={titleId} data-nearly-full={isNearlyFull ? '' : undefined}>
			<p className="storage-head">
				<span id={titleId}>{t('storage.label')}</span>
				<span className="storage-share">{usedShare}</span>
			</p>
			<div className="storage-bar" aria-hidden="true">
				{shares.map((share) => (
					<span key={share.category} data-category={share.category} style={{ width: `${(share.bytes / usage.quotaBytes) * PERCENT}%` }} />
				))}
			</div>
			<div className="storage-summary">
				<p className="storage-bytes">{t('storage.bytes', { used, quota })}</p>
				<button
					type="button"
					className="storage-toggle"
					aria-expanded={isShowingDetails}
					aria-controls={detailsId}
					onClick={() => setIsShowingDetails(!isShowingDetails)}
				>
					{t('storage.details')}
				</button>
			</div>
			<div id={detailsId} className="storage-details" hidden={!isShowingDetails}>
				{shares.length > 0 && (
					<ul className="storage-legend">
						{shares.map((share) => (
							<li key={share.category} data-category={share.category}>
								{t(`storage.categories.${share.category}`)}
								<span>{formatBytes(share.bytes, locale)}</span>
							</li>
						))}
					</ul>
				)}
				<p className="storage-items">{t('storage.items', { count: usage.itemCount, limit: usage.itemLimit })}</p>
			</div>
			<Link className="storage-link" to={ROUTES.storage}>
				{t('storage.manage')}
			</Link>
		</section>
	);
}

// The bytes of each kind of file, largest first.
function sharesByCategory(usage: UsageResponse): ReadonlyArray<CategoryShare> {
	const totals = new Map<FileCategory, number>();

	for (const entry of usage.byContentType) {
		const category = fileCategoryOfContentType(entry.contentType);

		totals.set(category, (totals.get(category) ?? 0) + entry.bytes);
	}

	return Array.from(totals, ([category, bytes]) => ({ category, bytes })).toSorted((left, right) => right.bytes - left.bytes);
}
