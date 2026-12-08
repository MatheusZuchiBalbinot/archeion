import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { patchDriveAtOnce } from '@/api/patchDriveAtOnce';
import { trackPendingChange } from '@/api/pendingChanges';
import { useToast } from '@/components/toast/toastContext';
import { FAILURE_DISPLAY, STATUS } from '@/constants/archeion';
import type { CachePatch } from '@/domain/drive/cachePatch';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

export type MutationState = { readonly status: 'idle' } | { readonly status: 'running' } | { readonly status: 'failed'; readonly code: ApiErrorCode };

// A failure the person fixes in the form shows next to the field (`inline`); any other, in a toast;
// `custom`, in the caller's own words, from `onResult`.
export type FailureDisplay = 'toast' | 'inline' | 'custom';

export type ApiMutationOptions<TInput, TData> = {
	readonly call: (input: TInput) => Promise<ApiResult<TData>>;
	readonly invalidates: ReadonlyArray<QueryKey>;
	// What the call changes even when it fails, such as the day's AI allowance.
	readonly invalidatesEitherWay?: ReadonlyArray<QueryKey>;
	readonly failureDisplay: FailureDisplay;
	// The change shown on the drive at once, before the API answers: for a change whose failure is rare
	// and cheap to take back (a star, a color, the trash with its "Undo"). A failure fetches the
	// `invalidates` again, which takes it back.
	readonly optimistic?: (input: TInput) => CachePatch;
	// Once per request that went, after its invalidations: a second run refused while the first was
	// on its way shares the first's answer, not its toast.
	readonly onResult?: (result: ApiResult<TData>, input: TInput) => void;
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
	optimistic,
	onResult,
}: ApiMutationOptions<TInput, TData>): ApiMutation<TInput, TData> {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const [state, setState] = useState<MutationState>(IDLE);
	// A ref, not the state: a double click sends both clicks before React renders "running".
	const inFlightRef = useRef<Promise<ApiResult<TData>> | null>(null);

	function run(input: TInput): Promise<ApiResult<TData>> {
		if (inFlightRef.current !== null) {
			return inFlightRef.current;
		}

		const pending = send(input).finally(() => {
			inFlightRef.current = null;
		});

		inFlightRef.current = pending;

		return pending;
	}

	async function send(input: TInput): Promise<ApiResult<TData>> {
		const result = await sendAndRefresh(input);

		onResult?.(result, input);

		return result;
	}

	async function sendAndRefresh(input: TInput): Promise<ApiResult<TData>> {
		setState({ status: 'running' });

		const patch = optimistic?.(input) ?? null;

		if (patch !== null) {
			await patchDriveAtOnce(queryClient, patch);
		}

		const result = await trackPendingChange(call(input));

		void invalidateAll(invalidatesEitherWay);

		if (!result.ok) {
			setState({ status: 'failed', code: result.error });
			showFailure(result.error);

			if (patch !== null) {
				void invalidateAll(invalidates);
			}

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
		if (failureDisplay !== FAILURE_DISPLAY.toast) {
			return;
		}

		showToast({ tone: 'error', message: describeApiError(code, t) });
	}

	return { state, isRunning: state.status === STATUS.running, run, reset: () => setState(IDLE) };
}
