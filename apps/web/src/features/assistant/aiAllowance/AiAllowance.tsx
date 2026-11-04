import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';

import styles from './AiAllowance.module.css';
import { allowanceLevelOf } from './allowanceLevel';

const ICON_SIZE = 14;

/**
 * How much of today's AI allowance is spent, so the limit is no surprise: near it, a warning in
 * words and an icon, not in color alone. Says nothing until the usage arrives, or if it cannot.
 */
export default function AiAllowance(): ReactElement | null {
	const { t } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.usage, queryFn: getUsage });

	if (data?.ok !== true) {
		return null;
	}

	const used = data.data.aiRequestsToday;
	const limit = data.data.aiRequestsPerDay;
	const level = allowanceLevelOf(used, limit);

	return (
		<p role="status" className={styles.aiAllowance} data-level={level}>
			{level !== 'plenty' && <TriangleAlert size={ICON_SIZE} aria-hidden="true" />}
			{t('assistant.allowance', { used, limit })}
			{level === 'nearlySpent' && ` · ${t('assistant.allowanceNearlySpent', { count: limit - used })}`}
			{level === 'spent' && ` · ${t('assistant.allowanceSpent')}`}
		</p>
	);
}
