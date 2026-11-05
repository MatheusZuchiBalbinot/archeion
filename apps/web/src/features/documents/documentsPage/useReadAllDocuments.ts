import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getPendingDocuments, readDocumentBatch } from '@/api/documentsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { aiFailureKeyOf } from '@/features/details/domain/aiFailure/aiFailure';

export type ReadAllState = { readonly status: 'idle' } | { readonly status: 'reading'; readonly done: number; readonly remaining: number };

export type ReadAllDocuments = {
	// The files that read like documents and have no fields yet.
	readonly pending: number;
	readonly state: ReadAllState;
	readonly start: () => Promise<void>;
};

type ReadOutcome = { readonly status: 'done'; readonly done: number } | { readonly status: 'failed'; readonly error: ApiErrorCode };

/**
 * Reads the fields of every file that looks like a document, a batch per request, until none is
 * left, a batch reads nothing new, or a request fails (the day's allowance, say). Leaving the page
 * stops it: each batch costs money.
 */
export function useReadAllDocuments(): ReadAllDocuments {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const { data } = useQuery({ queryKey: QUERY_KEYS.documentsPending, queryFn: getPendingDocuments });
	const [state, setState] = useState<ReadAllState>({ status: 'idle' });
	const isMountedRef = useRef(true);
	const pending = data?.ok === true ? data.data.count : 0;

	useEffect(() => {
		isMountedRef.current = true;

		return () => {
			isMountedRef.current = false;
		};
	}, []);

	async function start(): Promise<void> {
		const outcome = await readUntilDone();

		setState({ status: 'idle' });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });

		if (outcome.status === 'failed') {
			showToast({ tone: 'error', message: t(aiFailureKeyOf(outcome.error) ?? 'documents.readAll.failed') });

			return;
		}

		showToast({ tone: 'success', message: t('documents.readAll.done', { count: outcome.done }) });
	}

	async function readUntilDone(): Promise<ReadOutcome> {
		let done = 0;
		let remaining = pending;

		setState({ status: 'reading', done, remaining });

		while (remaining > 0 && isMountedRef.current) {
			const batch = await readDocumentBatch();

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
