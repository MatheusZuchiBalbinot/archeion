import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext';
import { FAILURE_DISPLAY, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

export type MutationState = { readonly status: 'idle' } | { readonly status: 'running' } | { readonly status: 'failed'; readonly code: ApiErrorCode };

// A failure the person fixes in the form shows next to the field (`inline`); any other, in a toast.
export type FailureDisplay = 'toast' | 'inline';

export type ApiMutationOptions<TInput, TData> = {
	readonly call: (input: TInput) => Promise<ApiResult<TData>>;
	readonly invalidates: ReadonlyArray<QueryKey>;
	// What the call changes even when it fails, such as the day's AI allowance.
	readonly invalidatesEitherWay?: ReadonlyArray<QueryKey>;
	readonly failureDisplay: FailureDisplay;
};

export type ApiMutation<TInput, TData> = {
	readonly state: MutationState;
	readonly isRunning: boolean;
	readonly run: (input: TInput) => Promise<ApiResult<TData>>;
	readonly reset: () => void;
};

const IDLE: MutationState = { status: 'idle' };

/**
 * One change sent to the API: whether it is running or why it failed, and what to fetch again once
 * it worked, declared once instead of by hand in each handler.
 */
export function useApiMutation<TInput, TData>({
	call,
	invalidates,
	invalidatesEitherWay = [],
	failureDisplay,
}: ApiMutationOptions<TInput, TData>): ApiMutation<TInput, TData> {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const [state, setState] = useState<MutationState>(IDLE);

	async function run(input: TInput): Promise<ApiResult<TData>> {
		setState({ status: 'running' });

		const result = await call(input);

		void invalidateAll(invalidatesEitherWay);

		if (!result.ok) {
			setState({ status: 'failed', code: result.error });
			showFailure(result.error);

			return result;
		}

		await invalidateAll(invalidates);
		setState(IDLE);

		return result;
	}

	function invalidateAll(queryKeys: ReadonlyArray<QueryKey>): Promise<unknown> {
		return Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
	}

	function showFailure(code: ApiErrorCode): void {
		if (failureDisplay === FAILURE_DISPLAY.inline) {
			return;
		}

		showToast({ tone: 'error', message: describeApiError(code, t) });
	}

	return { state, isRunning: state.status === STATUS.running, run, reset: () => setState(IDLE) };
}
