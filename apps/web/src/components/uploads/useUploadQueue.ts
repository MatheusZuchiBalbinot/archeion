import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import type { NameConflictChoice } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { completeUpload, sendToStorage, startUpload } from '@/api/uploadsApi';
import { checkBeforeUpload, uploadFailureOf } from '@/domain/uploadFailures';

import { isFinished, type ConflictChoice, type Upload, type UploadDestination, type Uploads, type UploadState } from './uploadsContext';

/**
 * Sends files one at a time: ticket from the API, bytes straight to storage, then the API's
 * content check. A new session (signing out, someone else signing in) or unmounting cancels what
 * is still in flight and empties the list; an abandoned upload is freed by the API later on.
 */
export function useUploadQueue(sessionKey: string | null): Uploads {
	const queryClient = useQueryClient();
	const [uploads, setUploads] = useState<ReadonlyArray<Upload>>([]);
	const [queueSession, setQueueSession] = useState(sessionKey);
	const queueRef = useRef<Promise<void>>(Promise.resolve());
	const nextIdRef = useRef(0);
	const abortControllerRef = useRef(new AbortController());
	// The files waiting for a choice about their name, to send again once it is made.
	const conflictingRef = useRef(new Map<number, { readonly file: File; readonly folderId: string }>());

	// Reset while rendering, React's way to drop state that belonged to the previous session.
	if (queueSession !== sessionKey) {
		setQueueSession(sessionKey);
		setUploads([]);
	}

	// One controller per session: a new session aborts the uploads of the one before.
	useEffect(() => {
		const abortController = new AbortController();

		abortControllerRef.current = abortController;

		return () => abortController.abort();
	}, [sessionKey]);

	function updateState(id: number, state: UploadState): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, state } : upload)));
	}

	async function upload(id: number, file: File, folderId: string, onConflict: NameConflictChoice): Promise<void> {
		const signal = abortControllerRef.current.signal;
		const earlyFailure = checkBeforeUpload(file);

		if (earlyFailure !== null || signal.aborted) {
			updateState(id, { status: 'failed', failure: earlyFailure ?? 'generic' });

			return;
		}

		updateState(id, { status: 'sending', progress: 0 });

		const ticket = await startUpload({ parentId: folderId, name: file.name, sizeBytes: file.size, onConflict });

		if (!ticket.ok && ticket.error === 'name_conflict' && onConflict === 'fail') {
			conflictingRef.current.set(id, { file, folderId });
			updateState(id, { status: 'conflict' });

			return;
		}

		if (!ticket.ok) {
			return fail(id, ticket);
		}

		// Keeping both gives the new file another name; the list says the one it got.
		if (ticket.data.name !== file.name) {
			rename(id, ticket.data.name);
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

	function rename(id: number, name: string): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, name } : upload)));
	}

	function fail(id: number, result: ApiResult<unknown> & { ok: false }): void {
		updateState(id, { status: 'failed', failure: uploadFailureOf(result.error) });
	}

	function enqueue(files: ReadonlyArray<File>, destination: UploadDestination): void {
		const added = files.map((file) => ({ id: takeId(), file }));
		const waiting: ReadonlyArray<Upload> = added.map(({ id, file }) => ({ id, name: file.name, destination, state: { status: 'waiting' } }));

		setUploads((current) => [...current, ...waiting]);

		for (const { id, file } of added) {
			// The catch keeps the queue going: one file failing unexpectedly must not stop the next ones.
			queueRef.current = queueRef.current
				.then(() => upload(id, file, destination.folderId, 'fail'))
				.catch(() => updateState(id, { status: 'failed', failure: 'generic' }));
		}
	}

	function takeId(): number {
		nextIdRef.current += 1;

		return nextIdRef.current;
	}

	function resolveConflict(id: number, choice: ConflictChoice): void {
		const conflicting = conflictingRef.current.get(id);

		if (conflicting === undefined) {
			return;
		}

		conflictingRef.current.delete(id);
		updateState(id, { status: 'waiting' });
		queueRef.current = queueRef.current
			.then(() => upload(id, conflicting.file, conflicting.folderId, choice))
			.catch(() => updateState(id, { status: 'failed', failure: 'generic' }));
	}

	function clearFinished(): void {
		// The files waiting for a choice leave with their rows.
		conflictingRef.current.clear();
		setUploads((current) => current.filter((upload) => !isFinished(upload)));
	}

	return { uploads, enqueue, clearFinished, resolveConflict };
}
