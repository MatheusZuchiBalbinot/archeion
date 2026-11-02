import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';
import { useDismissibleTooltip } from '@/components/ui/useDismissibleTooltip/useDismissibleTooltip';
import { ROUTES } from '@/constants/routes';
import { sharesByCategory } from '@/domain/items/storageShares';
import { formatBytes } from '@/lib/formatBytes';

// From here on the space left is shown in amber: an upload may no longer fit.
const NEARLY_FULL_RATIO = 0.9;
const PERCENT = 100;
const MAX_PERCENT_DIGITS = 0;

/**
 * How much of the account's space is taken, and by what kind of file, in the colors of the file
 * icons: the whole card is the way to the storage page, which its tooltip says. The bar only draws
 * what the words already say.
 */
export default function StorageMeter(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.usage, queryFn: getUsage });
	const tooltipProps = useDismissibleTooltip();
	const locale = i18n.resolvedLanguage ?? i18n.language;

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
			<span className="storage-head">
				<span>{t('storage.label')}</span>
				<span className="storage-share">{usedShare}</span>
			</span>
			<span className="storage-bar" aria-hidden="true">
				{shares.map((share) => (
					<span key={share.category} data-category={share.category} style={{ width: `${(share.bytes / usage.quotaBytes) * PERCENT}%` }} />
				))}
			</span>
			<span className="storage-bytes">{bytes}</span>
			{/* Where it leads, after what it shows, in its name: the tooltip says the same to the eye. */}
			<span className="visually-hidden">{action}</span>
		</Link>
	);
}
