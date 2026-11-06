import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { documentsPendingQuery, readDocumentBatch } from '@/api/drive/documentsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import { STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { aiFailureKeyOf } from '@/features/details/domain/aiFailure/aiFailure';

export type ReadAllState = { readonly status: 'idle' } | { readonly status: 'reading'; readonly done: number; readonly remaining: number };

export type ReadAllDocuments = {
	// The files that read like documents and have no fields yet.
	readonly pending: number;
	readonly state: ReadAllState;
	readonly start: () => Promise<void>;
};

type ReadOutcome =
	{ readonly status: 'done'; readonly done: number } | { readonly status: 'failed'; readonly error: ApiErrorCode } | { readonly status: 'stopped' };

/**
 * Reads the fields of every file that looks like a document, a batch per request, until none is
 * left, a batch reads nothing new, or a request fails (the day's allowance, say). Leaving the page
 * stops it: each batch costs money.
 */
export function useReadAllDocuments(): ReadAllDocuments {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const { data } = useQuery(documentsPendingQuery);
	const [state, setState] = useState<ReadAllState>({ status: 'idle' });
	const leavingRef = useRef<AbortController | null>(null);
	const pending = data?.ok === true ? data.data.count : 0;

	useEffect(() => {
		const leaving = new AbortController();

		leavingRef.current = leaving;

		return () => leaving.abort();
	}, []);

	async function start(): Promise<void> {
		const signal = leavingRef.current?.signal;

		if (signal === undefined) {
			return;
		}

		const outcome = await readUntilDone(signal);

		if (outcome.status === STATUS.stopped) {
			return;
		}

		setState({ status: 'idle' });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });

		if (outcome.status === STATUS.failed) {
			showToast({ tone: 'error', message: t(aiFailureKeyOf(outcome.error) ?? 'documents.readAll.failed') });

			return;
		}

		showToast({ tone: 'success', message: t('documents.readAll.done', { count: outcome.done }) });
	}

	async function readUntilDone(signal: AbortSignal): Promise<ReadOutcome> {
		let done = 0;
		let remaining = pending;

		setState({ status: 'reading', done, remaining });

		while (remaining > 0) {
			const batch = await readDocumentBatch(signal);

			if (signal.aborted) {
				return { status: 'stopped' };
			}

			if (!batch.ok) {
				return { status: 'failed', error: batch.error };
			}

			done += batch.data.read;
			remaining = batch.data.remaining;
			setState({ status: 'reading', done, remaining });

			// The API keeps what the model could not read and does not ask about it again; a batch that
			// went through nothing means what is left has no text to read yet.
			const isStalled = batch.data.read + batch.data.failed === 0;

			if (isStalled) {
				break;
			}
		}

		return { status: 'done', done };
	}

	return { pending, state, start };
}
