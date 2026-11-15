import { useEffect, useRef } from 'react';

import { isFinished, type ConflictChoice, type Upload, type UploadDestination, type Uploads } from '../uploadsContext';
import { useUploadList } from './useUploadList';
import { CANCELED_BY_PERSON, useUploadSender, type QueuedFile, type UploadSenderInput, type UploadTask } from './useUploadSender';

// A few at once fill the connection without one big file holding the rest back; the API's limit
// on starts per minute stays far away.
const MAX_PARALLEL_UPLOADS = 3;

/**
 * Sends files a few at a time. Each can be canceled while it waits or sends, and tried again after
 * a failure a second try can fix. A new session (signing out, someone else signing in) or
 * unmounting cancels what is still in flight and empties the list; the API frees those later on.
 */
export function useUploadQueue(sessionKey: string | null): Uploads {
	const { uploads, add, updateState, rename, removeFinished } = useUploadList(sessionKey);
	const senderInput: UploadSenderInput = { sessionKey, updateState, rename };
	const { send, discardStarted } = useUploadSender(senderInput);
	const nextIdRef = useRef(0);
	const filesRef = useRef(new Map<number, QueuedFile>());
	const pendingRef = useRef<UploadTask[]>([]);
	const runningRef = useRef(0);
	const controllersRef = useRef(new Map<number, AbortController>());

	// A new session, or leaving, aborts every upload of the one before.
	useEffect(() => {
		const controllers = controllersRef.current;
		const pending = pendingRef.current;
		const files = filesRef.current;

		return () => {
			pending.length = 0;
			// The files of a session that ended are never sent again: let them go.
			files.clear();

			for (const controller of controllers.values()) {
				controller.abort();
			}

			controllers.clear();
		};
	}, [sessionKey]);

	function schedule(task: UploadTask): void {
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

	async function run(task: UploadTask): Promise<void> {
		const queued = filesRef.current.get(task.id);

		if (queued === undefined) {
			return;
		}

		const controller = new AbortController();

		controllersRef.current.set(task.id, controller);

		try {
			await send(task, queued, controller.signal);
		} catch {
			// One file failing unexpectedly must not stop the others.
			updateState(task.id, { status: 'failed', failure: 'generic' });
		} finally {
			controllersRef.current.delete(task.id);
		}
	}

	function enqueue(files: ReadonlyArray<File>, destination: UploadDestination): void {
		const added = files.map((file) => ({ id: takeId(), file }));
		const waiting: ReadonlyArray<Upload> = added.map(({ id, file }) => ({ id, name: file.name, destination, state: { status: 'waiting' } }));

		add(waiting);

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

		removeFinished();
	}

	return { uploads, enqueue, clearFinished, resolveConflict, cancel, retry };
}
