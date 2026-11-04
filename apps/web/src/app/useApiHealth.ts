import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';

import type { HealthResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { getHealth } from '@/api/healthApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { assertUnreachable } from '@/lib/assertUnreachable';

export type ApiHealth = { status: 'loading' } | { status: 'ready'; version: string } | { status: 'unavailable' };

export function useApiHealth(): ApiHealth {
	const { data } = useQuery({ queryKey: QUERY_KEYS.health, queryFn: getHealth });

	return toApiHealth(data);
}

export function describeApiHealth(apiHealth: ApiHealth, t: TFunction): string {
	switch (apiHealth.status) {
		case 'loading':
			return t('layout.apiHealth.loading');
		case 'ready':
			return t('layout.apiHealth.ready', { version: apiHealth.version });
		case 'unavailable':
			return t('layout.apiHealth.unavailable');
		default:
			return assertUnreachable(apiHealth);
	}
}

function toApiHealth(result: ApiResult<HealthResponse> | undefined): ApiHealth {
	if (result === undefined) {
		return { status: 'loading' };
	}

	if (!result.ok) {
		return { status: 'unavailable' };
	}

	return { status: 'ready', version: result.data.version };
}
