import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { NAME_CONFLICT_CHOICE, type FileDto, type NameConflictChoice } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { completeUpload, discardUpload, sendToStorage, startUpload } from '@/api/drive/uploadsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { API_ERROR_CODE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';

import { checkSentUpload } from '../checkSentUpload';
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

// An upload the API started for a file: until it is checked or discarded, it holds the name.
type StartedUpload = {
	readonly uploadId: string;
	// The bytes reached storage: another try only asks for the check again.
	readonly isSent: boolean;
};

// A few at once fill the connection without one big file holding the rest back; the API's limit
// on starts per minute stays far away.
const MAX_PARALLEL_UPLOADS = 3;
// The abort reason of a cancel the person asked for, apart from a new session's.
const CANCELED_BY_PERSON = 'canceledByPerson';

/**
 * Sends files a few at a time: ticket from the API, bytes straight to storage, then the API's
 * content check. Each can be canceled while it waits or sends, which gives the name and the bytes
 * back at once, and tried again after a failure a second try can fix: once the bytes are sent,
 * only the check is asked again. A new session (signing out, someone else signing in) or
 * unmounting cancels what is still in flight and empties the list; the API frees those later on.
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
	const startedRef = useRef(new Map<number, StartedUpload>());

	// Reset while rendering, React's way to drop state that belonged to the previous session.
	if (queueSession !== sessionKey) {
		setQueueSession(sessionKey);
		setUploads([]);
	}

	// A new session, or leaving, aborts every upload of the one before.
	useEffect(() => {
		const controllers = controllersRef.current;
		const pending = pendingRef.current;
		const files = filesRef.current;
		const started = startedRef.current;

		return () => {
			pending.length = 0;
			// The files of a session that ended are never sent again: let them go.
			files.clear();
			started.clear();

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
		const started = startedRef.current.get(id);

		if (started?.isSent === true) {
			return check(id, started.uploadId, folderId, signal);
		}

		// A try that never sent its bytes still holds the name the next one asks for.
		await discardStarted(id);

		const earlyFailure = checkBeforeUpload(file);

		if (earlyFailure !== null) {
			updateState(id, { status: 'failed', failure: earlyFailure });

			return;
		}

		updateState(id, { status: 'sending', progress: 0 });

		const ticket = await startUpload({ parentId: folderId, name: file.name, sizeBytes: file.size, onConflict });

		if (ticket.ok) {
			startedRef.current.set(id, { uploadId: ticket.data.uploadId, isSent: false });
		}

		if (signal.aborted) {
			return settleAborted(id, signal);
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
			return settleAborted(id, signal);
		}

		if (!sent.ok) {
			return fail(id, sent);
		}

		startedRef.current.set(id, { uploadId: ticket.data.uploadId, isSent: true });

		return check(id, ticket.data.uploadId, folderId, signal);
	}

	async function check(id: number, uploadId: string, folderId: string, signal: AbortSignal): Promise<void> {
		updateState(id, { status: 'checking' });

		const completed = await checkSentUpload((checkSignal) => completeUpload(uploadId, checkSignal), signal);

		if (signal.aborted) {
			return settleAbortedCheck(id, uploadId, folderId, signal);
		}

		// The API gave the upload up: the person chooses again, against the file as it is now.
		if (!completed.ok && completed.error === API_ERROR_CODE.version_conflict) {
			startedRef.current.delete(id);

			return updateState(id, { status: 'conflict' });
		}

		if (!completed.ok) {
			forgetGoneUpload(id, completed.error);

			return fail(id, completed);
		}

		await finish(id, completed.data, folderId);
	}

	async function finish(id: number, file: FileDto, folderId: string): Promise<void> {
		startedRef.current.delete(id);
		updateState(id, { status: 'done', isOrganized: file.parentId !== folderId });
		markItems([file.id]);
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	// Aborting only stops waiting: the server may have published the file already. Then the
	// discard finds no upload, and the file the API keeps for a repeated check shows as sent.
	async function settleAbortedCheck(id: number, uploadId: string, folderId: string, signal: AbortSignal): Promise<void> {
		if (signal.reason !== CANCELED_BY_PERSON) {
			return;
		}

		startedRef.current.delete(id);

		const discarded = await discardUpload(uploadId);
		const isPublished = !discarded.ok && discarded.error === API_ERROR_CODE.not_found;

		if (!isPublished) {
			return updateState(id, { status: 'canceled' });
		}

		const published = await completeUpload(uploadId);

		if (!published.ok) {
			return updateState(id, { status: 'canceled' });
		}

		await finish(id, published.data, folderId);
	}

	// Refused content is deleted, and an upload left too long is freed: another try starts over.
	function forgetGoneUpload(id: number, code: ApiErrorCode): void {
		const isGone = code === API_ERROR_CODE.not_found || code === API_ERROR_CODE.file_content_rejected;

		if (isGone) {
			startedRef.current.delete(id);
		}
	}

	// The person's cancel gives back what the upload holds before it shows as canceled, so trying
	// again finds the name free. A new session's leaves it to the API: the request would go without
	// the session it belongs to.
	async function settleAborted(id: number, signal: AbortSignal): Promise<void> {
		if (signal.reason !== CANCELED_BY_PERSON) {
			return;
		}

		await discardStarted(id);
		updateState(id, { status: 'canceled' });
	}

	async function discardStarted(id: number): Promise<void> {
		const started = startedRef.current.get(id);

		if (started === undefined) {
			return;
		}

		startedRef.current.delete(id);
		// Best effort: one the API did not hear about is freed by it an hour after the ticket expires.
		await discardUpload(started.uploadId);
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

	// Waiting: it leaves the queue. Sending or checking: its request is aborted, and the run marks it canceled.
	function cancel(id: number): void {
		const waitingIndex = pendingRef.current.findIndex((task) => task.id === id);

		if (waitingIndex !== -1) {
			pendingRef.current.splice(waitingIndex, 1);
			void cancelWaiting(id);

			return;
		}

		controllersRef.current.get(id)?.abort(CANCELED_BY_PERSON);
	}

	// Waiting for another try, it may still hold an upload started by the one before.
	async function cancelWaiting(id: number): Promise<void> {
		await discardStarted(id);
		updateState(id, { status: 'canceled' });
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
