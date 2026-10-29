import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';
import { formatBytes } from '@/lib/formatBytes';

// From here on the bar turns amber: an upload may no longer fit.
const NEARLY_FULL_RATIO = 0.9;
const PERCENT = 100;

/**
 * How much of the account's space is taken, so the limit is known before an upload fails on it.
 * The bar only draws what the words already say.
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
	const used = formatBytes(usage.usedBytes, locale);
	const quota = formatBytes(usage.quotaBytes, locale);

	return (
		<section className="storage" aria-label={t('storage.label')}>
			<p className="storage-bytes">{t('storage.bytes', { used, quota })}</p>
			<div className="storage-bar" data-nearly-full={isNearlyFull ? '' : undefined} aria-hidden="true">
				<span style={{ width: `${ratio * PERCENT}%` }} />
			</div>
			<p className="storage-items">{t('storage.items', { count: usage.itemCount, limit: usage.itemLimit })}</p>
		</section>
	);
}
