import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { completeUpload, sendToStorage, startUpload } from '@/api/uploadsApi';

import { checkBeforeUpload, uploadFailureOf, type UploadFailure } from '../uploadFailures';

export type UploadState =
	| { status: 'waiting' }
	| { status: 'sending'; progress: number }
	| { status: 'checking' }
	| { status: 'done' }
	| { status: 'failed'; failure: UploadFailure };

export type Upload = {
	readonly id: number;
	readonly name: string;
	readonly state: UploadState;
};

export type FileUploads = {
	readonly uploads: ReadonlyArray<Upload>;
	readonly enqueue: (files: ReadonlyArray<File>) => void;
	readonly clearFinished: () => void;
};

/**
 * Sends files to a folder one at a time: ticket from the API, bytes straight to storage, then the
 * API's content check. Leaving the folder cancels what is still in flight; an abandoned upload is
 * freed by the API later on.
 */
export function useFileUploads(folderId: string): FileUploads {
	const queryClient = useQueryClient();
	const [uploads, setUploads] = useState<ReadonlyArray<Upload>>([]);
	const queueRef = useRef<Promise<void>>(Promise.resolve());
	const nextIdRef = useRef(0);
	const abortControllerRef = useRef(new AbortController());

	useEffect(() => {
		const abortController = new AbortController();

		abortControllerRef.current = abortController;

		return () => abortController.abort();
	}, []);

	function updateState(id: number, state: UploadState): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, state } : upload)));
	}

	async function upload(id: number, file: File): Promise<void> {
		const signal = abortControllerRef.current.signal;
		const earlyFailure = checkBeforeUpload(file);

		if (earlyFailure !== null || signal.aborted) {
			updateState(id, { status: 'failed', failure: earlyFailure ?? 'generic' });

			return;
		}

		updateState(id, { status: 'sending', progress: 0 });

		const ticket = await startUpload({ parentId: folderId, name: file.name, sizeBytes: file.size });

		if (!ticket.ok) {
			return fail(id, ticket);
		}

		const onProgress = (progress: number): void => updateState(id, { status: 'sending', progress });
		const sent = await sendToStorage({ ticket: ticket.data, file, onProgress, signal });

		if (!sent.ok) {
			return fail(id, sent);
		}

		updateState(id, { status: 'checking' });

		const completed = await completeUpload(ticket.data.uploadId);

		if (!completed.ok) {
			return fail(id, completed);
		}

		updateState(id, { status: 'done' });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	function fail(id: number, result: ApiResult<unknown> & { ok: false }): void {
		updateState(id, { status: 'failed', failure: uploadFailureOf(result.error) });
	}

	function enqueue(files: ReadonlyArray<File>): void {
		const added = files.map((file) => ({ id: takeId(), file }));
		const waiting: ReadonlyArray<Upload> = added.map(({ id, file }) => ({ id, name: file.name, state: { status: 'waiting' } }));

		setUploads((current) => [...current, ...waiting]);

		for (const { id, file } of added) {
			// The catch keeps the queue going: one file failing unexpectedly must not stop the next ones.
			queueRef.current = queueRef.current.then(() => upload(id, file)).catch(() => updateState(id, { status: 'failed', failure: 'generic' }));
		}
	}

	function takeId(): number {
		nextIdRef.current += 1;

		return nextIdRef.current;
	}

	function clearFinished(): void {
		setUploads((current) => current.filter(isUnfinished));
	}

	return { uploads, enqueue, clearFinished };
}

function isUnfinished(upload: Upload): boolean {
	return upload.state.status !== 'done' && upload.state.status !== 'failed';
}
