import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { NAME_CONFLICT_CHOICE, type NameConflictChoice } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { completeUpload, sendToStorage, startUpload } from '@/api/drive/uploadsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { API_ERROR_CODE } from '@/constants/archeion';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';

import { checkBeforeUpload, uploadFailureOf } from '../domain/uploadFailures';
import { isFinished, type ConflictChoice, type Upload, type UploadDestination, type Uploads, type UploadState } from '../uploadsContext';

type QueuedFile = {
	readonly file: File;
	readonly folderId: string;
};

type Task = {
	readonly id: number;
	readonly onConflict: NameConflictChoice;
};

// A few at once fill the connection without one big file holding the rest back; the API's limit
// on starts per minute stays far away.
const MAX_PARALLEL_UPLOADS = 3;

/**
 * Sends files a few at a time: ticket from the API, bytes straight to storage, then the API's
 * content check. Each can be canceled while it waits or sends, and tried again after a failure a
 * second try can fix. A new session (signing out, someone else signing in) or unmounting cancels
 * what is still in flight and empties the list; an abandoned upload is freed by the API later on.
 */
export function useUploadQueue(sessionKey: string | null): Uploads {
	const queryClient = useQueryClient();
	const { markItems } = useSpotlight();
	const [uploads, setUploads] = useState<ReadonlyArray<Upload>>([]);
	const [queueSession, setQueueSession] = useState(sessionKey);
	const nextIdRef = useRef(0);
	const filesRef = useRef(new Map<number, QueuedFile>());
	const pendingRef = useRef<Task[]>([]);
	const runningRef = useRef(0);
	const controllersRef = useRef(new Map<number, AbortController>());

	// Reset while rendering, React's way to drop state that belonged to the previous session.
	if (queueSession !== sessionKey) {
		setQueueSession(sessionKey);
		setUploads([]);
	}

	// A new session, or leaving, aborts every upload of the one before.
	useEffect(() => {
		const controllers = controllersRef.current;
		const pending = pendingRef.current;

		return () => {
			pending.length = 0;

			for (const controller of controllers.values()) {
				controller.abort();
			}

			controllers.clear();
		};
	}, [sessionKey]);

	function updateState(id: number, state: UploadState): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, state } : upload)));
	}

	function rename(id: number, name: string): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, name } : upload)));
	}

	function schedule(task: Task): void {
		pendingRef.current.push(task);
		updateState(task.id, { status: 'waiting' });
		pump();
	}

	function pump(): void {
		while (runningRef.current < MAX_PARALLEL_UPLOADS && pendingRef.current.length > 0) {
			const task = pendingRef.current.shift();

			if (task === undefined) {
				return;
			}

			runningRef.current += 1;
			void run(task).finally(() => {
				runningRef.current -= 1;
				pump();
			});
		}
	}

	async function run(task: Task): Promise<void> {
		const queued = filesRef.current.get(task.id);

		if (queued === undefined) {
			return;
		}

		const controller = new AbortController();

		controllersRef.current.set(task.id, controller);

		try {
			await upload(task, queued, controller.signal);
		} catch {
			// One file failing unexpectedly must not stop the others.
			updateState(task.id, { status: 'failed', failure: 'generic' });
		} finally {
			controllersRef.current.delete(task.id);
		}
	}

	async function upload({ id, onConflict }: Task, { file, folderId }: QueuedFile, signal: AbortSignal): Promise<void> {
		const earlyFailure = checkBeforeUpload(file);

		if (earlyFailure !== null) {
			updateState(id, { status: 'failed', failure: earlyFailure });

			return;
		}

		updateState(id, { status: 'sending', progress: 0 });

		const ticket = await startUpload({ parentId: folderId, name: file.name, sizeBytes: file.size, onConflict });

		if (signal.aborted) {
			return updateState(id, { status: 'canceled' });
		}

		if (!ticket.ok && ticket.error === API_ERROR_CODE.name_conflict && onConflict === NAME_CONFLICT_CHOICE.fail) {
			return updateState(id, { status: 'conflict' });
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

		if (signal.aborted) {
			return updateState(id, { status: 'canceled' });
		}

		if (!sent.ok) {
			return fail(id, sent);
		}

		updateState(id, { status: 'checking' });

		const completed = await completeUpload(ticket.data.uploadId);

		if (!completed.ok) {
			return fail(id, completed);
		}

		updateState(id, { status: 'done', isOrganized: completed.data.parentId !== folderId });
		markItems([completed.data.id]);
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	function fail(id: number, result: ApiResult<unknown> & { ok: false }): void {
		updateState(id, { status: 'failed', failure: uploadFailureOf(result.error) });
	}

	function enqueue(files: ReadonlyArray<File>, destination: UploadDestination): void {
		const added = files.map((file) => ({ id: takeId(), file }));
		const waiting: ReadonlyArray<Upload> = added.map(({ id, file }) => ({ id, name: file.name, destination, state: { status: 'waiting' } }));

		setUploads((current) => [...current, ...waiting]);

		for (const { id, file } of added) {
			filesRef.current.set(id, { file, folderId: destination.folderId });
			schedule({ id, onConflict: 'fail' });
		}
	}

	function takeId(): number {
		nextIdRef.current += 1;

		return nextIdRef.current;
	}

	function resolveConflict(id: number, choice: ConflictChoice): void {
		schedule({ id, onConflict: choice });
	}

	function retry(id: number): void {
		schedule({ id, onConflict: 'fail' });
	}

	// Waiting: it leaves the queue. Sending: its request is aborted, and the run marks it canceled.
	function cancel(id: number): void {
		const waitingIndex = pendingRef.current.findIndex((task) => task.id === id);

		if (waitingIndex !== -1) {
			pendingRef.current.splice(waitingIndex, 1);
			updateState(id, { status: 'canceled' });

			return;
		}

		controllersRef.current.get(id)?.abort();
	}

	function clearFinished(): void {
		const finishedIds = uploads.filter(isFinished).map((upload) => upload.id);

		for (const id of finishedIds) {
			filesRef.current.delete(id);
		}

		setUploads((current) => current.filter((upload) => !isFinished(upload)));
	}

	return { uploads, enqueue, clearFinished, resolveConflict, cancel, retry };
}
