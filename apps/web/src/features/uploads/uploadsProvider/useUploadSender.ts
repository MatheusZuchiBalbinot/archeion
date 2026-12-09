import { useEffect, useRef } from 'react';

import { NAME_CONFLICT_CHOICE, type FileDto, type NameConflictChoice, type UploadTicket } from '@archeion/shared';

import type { ApiFailure } from '@/api/client';
import { completeUpload, discardUpload, sendToStorage, startUpload } from '@/api/drive/uploadsApi';
import { API_ERROR_CODE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/apiErrorCode';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { useAcceptsDownloadOnlyFiles } from '@/features/session/useAcceptsDownloadOnlyFiles';

import { checkSentUpload } from '../checkSentUpload/checkSentUpload';
import { checkBeforeUpload, uploadFailureOf } from '../domain/uploadFailures/uploadFailures';
import { useDriveRefresh } from './useDriveRefresh';
import type { UploadList } from './useUploadList';

export type QueuedFile = {
	readonly file: File;
	readonly folderId: string;
};

export type UploadTask = {
	readonly id: number;
	readonly onConflict: NameConflictChoice;
};

export type UploadSenderInput = Pick<UploadList, 'updateState' | 'rename'> & {
	readonly sessionKey: string | null;
};

export type UploadSender = {
	readonly send: (task: UploadTask, queued: QueuedFile, signal: AbortSignal) => Promise<void>;
	readonly discardStarted: (id: number) => Promise<void>;
};

// One try at a file, from the ticket to the check.
type Attempt = {
	readonly id: number;
	readonly queued: QueuedFile;
	readonly signal: AbortSignal;
};

// An upload the API started for a file: until it is checked or discarded, it holds the name.
type StartedUpload = {
	readonly uploadId: string;
	// The bytes reached storage: another try only asks for the check again.
	readonly isSent: boolean;
};

// The abort reason of a cancel the person asked for, apart from a new session's.
export const CANCELED_BY_PERSON = 'canceledByPerson';

/**
 * Ticket from the API, bytes straight to storage, then the API's content check. Once the bytes are sent, another try
 * only asks for the check again; a try that never sent them, or the person's cancel, gives the name and the bytes back
 * first.
 */
export function useUploadSender({ sessionKey, updateState, rename }: UploadSenderInput): UploadSender {
	const refreshDrive = useDriveRefresh();
	const { markItems } = useSpotlight();
	const startedRef = useRef(new Map<number, StartedUpload>());
	const acceptsDownloadOnlyFiles = useAcceptsDownloadOnlyFiles();

	// The uploads of a session that ended are never tried again: the API frees them later on.
	useEffect(() => {
		const started = startedRef.current;

		return () => {
			started.clear();
		};
	}, [sessionKey]);

	async function send(task: UploadTask, queued: QueuedFile, signal: AbortSignal): Promise<void> {
		const attempt: Attempt = { id: task.id, queued, signal };
		const started = startedRef.current.get(task.id);

		if (started?.isSent === true) {
			return check(attempt, started.uploadId);
		}

		// A try that never sent its bytes still holds the name the next one asks for.
		await discardStarted(task.id);

		const earlyFailure = checkBeforeUpload(queued.file, acceptsDownloadOnlyFiles);

		if (earlyFailure !== null) {
			return updateState(task.id, { status: 'failed', failure: earlyFailure });
		}

		const ticket = await takeTicket(attempt, task.onConflict);

		if (ticket === null) {
			return;
		}

		return sendBytes(attempt, ticket);
	}

	// Null when the try already ended: canceled, refused, or waiting for the person to choose a name.
	async function takeTicket(
		{ id, queued, signal }: Attempt,
		onConflict: NameConflictChoice,
	): Promise<UploadTicket | null> {
		updateState(id, { status: 'sending', progress: 0 });

		const { file, folderId } = queued;
		const ticket = await startUpload({ parentId: folderId, name: file.name, sizeBytes: file.size, onConflict });

		if (ticket.ok) {
			startedRef.current.set(id, { uploadId: ticket.data.uploadId, isSent: false });
		}

		if (signal.aborted) {
			await settleAborted(id, signal);

			return null;
		}

		if (!ticket.ok) {
			settleRefusedTicket(id, ticket, onConflict);

			return null;
		}

		return ticket.data;
	}

	function settleRefusedTicket(id: number, refused: ApiFailure, onConflict: NameConflictChoice): void {
		const isNameToChoose = refused.error === API_ERROR_CODE.name_conflict && onConflict === NAME_CONFLICT_CHOICE.fail;

		if (isNameToChoose) {
			updateState(id, { status: 'conflict' });

			return;
		}

		fail(id, refused);
	}

	async function sendBytes(attempt: Attempt, ticket: UploadTicket): Promise<void> {
		const { id, queued, signal } = attempt;
		const { file } = queued;

		// Keeping both gives the new file another name; the list says the one it got.
		if (ticket.name !== file.name) {
			rename(id, ticket.name);
		}

		const onProgress = (progress: number): void => updateState(id, { status: 'sending', progress });
		const sent = await sendToStorage({ ticket, file, onProgress, signal });

		if (signal.aborted) {
			return settleAborted(id, signal);
		}

		if (!sent.ok) {
			return fail(id, sent);
		}

		startedRef.current.set(id, { uploadId: ticket.uploadId, isSent: true });

		return check(attempt, ticket.uploadId);
	}

	async function check(attempt: Attempt, uploadId: string): Promise<void> {
		const { id, queued, signal } = attempt;

		updateState(id, { status: 'checking' });

		const completed = await checkSentUpload((checkSignal) => completeUpload(uploadId, checkSignal), signal);

		if (signal.aborted) {
			return settleAbortedCheck(attempt, uploadId);
		}

		// The API gave the upload up: the person chooses again, against the file as it is now.
		const isGivenUp = !completed.ok && completed.error === API_ERROR_CODE.version_conflict;

		if (isGivenUp) {
			startedRef.current.delete(id);

			return updateState(id, { status: 'conflict' });
		}

		if (!completed.ok) {
			forgetGoneUpload(id, completed.error);

			return fail(id, completed);
		}

		finish(id, completed.data, queued.folderId);
	}

	function finish(id: number, file: FileDto, folderId: string): void {
		startedRef.current.delete(id);
		updateState(id, { status: 'done', isOrganized: file.parentId !== folderId });
		markItems([file.id]);
		refreshDrive();
	}

	// Aborting only stops waiting: the server may have published the file already. Then the
	// discard finds no upload, and the file the API keeps for a repeated check shows as sent.
	async function settleAbortedCheck({ id, queued, signal }: Attempt, uploadId: string): Promise<void> {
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

		finish(id, published.data, queued.folderId);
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

	function fail(id: number, result: ApiFailure): void {
		updateState(id, { status: 'failed', failure: uploadFailureOf(result.error) });
	}

	return { send, discardStarted };
}
