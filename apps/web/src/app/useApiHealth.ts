import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';

import type { HealthResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { healthQuery } from '@/api/healthApi';
import { STATUS } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

export type ApiHealth = { status: 'loading' } | { status: 'ready'; version: string } | { status: 'unavailable' };

export function useApiHealth(): ApiHealth {
	const { data, isError } = useQuery({ ...healthQuery });

	// The health says how the API is now: a failed check wins over the last good one.
	if (isError) {
		return { status: 'unavailable' };
	}

	return toApiHealth(data);
}

export function describeApiHealth(apiHealth: ApiHealth, t: TFunction): string {
	switch (apiHealth.status) {
		case STATUS.loading:
			return t('layout.apiHealth.loading');
		case STATUS.ready:
			return t('layout.apiHealth.ready', { version: apiHealth.version });
		case STATUS.unavailable:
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
