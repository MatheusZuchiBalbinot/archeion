import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';
import { ROUTES } from '@/app/routes';
import { formatBytes } from '@/lib/formatBytes';

// From here on the space left is shown in amber: an upload may no longer fit.
const NEARLY_FULL_RATIO = 0.9;
const MAX_PERCENT_DIGITS = 0;
// The ring's circle in its 36-unit box, and the length of its line.
const RING_RADIUS = 15;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
// A few bytes still show a sliver, so the ring never reads as empty when something is stored.
const MIN_VISIBLE_RATIO = 0.02;

/**
 * How much of the account's space is taken, as a small ring and its share beside the account, at
 * the foot of the sidebar: a way to the storage page, which says what takes it. The figures are in
 * its name and in its tooltip.
 */
export default function StorageMeter(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.usage, queryFn: getUsage });
	const locale = i18n.resolvedLanguage ?? i18n.language;

	if (data?.ok !== true) {
		return null;
	}

	const usage = data.data;
	const ratio = Math.min(1, usage.usedBytes / usage.quotaBytes);
	const isNearlyFull = ratio >= NEARLY_FULL_RATIO;
	const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: MAX_PERCENT_DIGITS });
	const share = percentFormat.format(ratio);
	const bytes = t('storage.bytes', { used: formatBytes(usage.usedBytes, locale), quota: formatBytes(usage.quotaBytes, locale) });
	const drawnRatio = usage.usedBytes === 0 ? 0 : Math.max(MIN_VISIBLE_RATIO, ratio);

	return (
		<Link
			className="storage-ring"
			to={ROUTES.storage}
			aria-label={t('storage.ringLabel', { share, bytes })}
			data-tooltip={bytes}
			data-nearly-full={isNearlyFull ? '' : undefined}
		>
			<svg viewBox="0 0 36 36" aria-hidden="true">
				<circle className="storage-ring-track" cx="18" cy="18" r={RING_RADIUS} />
				<circle
					className="storage-ring-used"
					cx="18"
					cy="18"
					r={RING_RADIUS}
					strokeDasharray={`${String(drawnRatio * RING_LENGTH)} ${String(RING_LENGTH)}`}
				/>
			</svg>
			<span className="storage-ring-share">{share}</span>
		</Link>
	);
}
