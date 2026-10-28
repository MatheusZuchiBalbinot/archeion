import { useQuery } from '@tanstack/react-query';

import type { HealthResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { getHealth } from '@/api/healthApi';

export type ApiHealth = { status: 'loading' } | { status: 'ready'; version: string } | { status: 'unavailable' };

const HEALTH_QUERY_KEY = ['health'] as const;

export function useApiHealth(): ApiHealth {
	const { data } = useQuery({ queryKey: HEALTH_QUERY_KEY, queryFn: getHealth });

	return toApiHealth(data);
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
