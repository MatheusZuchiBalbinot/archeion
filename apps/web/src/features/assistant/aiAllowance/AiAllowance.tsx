import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getUsage } from '@/api/sessionApi';

import styles from './AiAllowance.module.css';

/**
 * How much of today's AI allowance is spent, so the limit is no surprise. Says nothing until the
 * usage arrives, or if it cannot.
 */
export default function AiAllowance(): ReactElement | null {
	const { t } = useTranslation();
	const { data } = useQuery({ queryKey: QUERY_KEYS.usage, queryFn: getUsage });

	if (data?.ok !== true) {
		return null;
	}

	return (
		<p role="status" className={styles.aiAllowance}>
			{t('assistant.allowance', { used: data.data.aiRequestsToday, limit: data.data.aiRequestsPerDay })}
		</p>
	);
}
