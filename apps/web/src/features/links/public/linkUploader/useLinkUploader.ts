import { useEffect, useRef, useState } from 'react';

import { nodeNameSchema } from '@archeion/shared';

import { sendToStorage } from '@/api/drive/uploadsApi';
import { completeLinkUpload, discardLinkUpload, startLinkUpload } from '@/api/links/uploadLinksApi';
import { API_ERROR_CODE, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { checkSentUpload, isTransientCheckFailure } from '@/features/uploads/checkSentUpload';
import { checkBeforeUpload, errorCodeOfLocalFailure } from '@/features/uploads/domain/uploadFailures';
import { useLatest } from '@/hooks/useLatest';

export type SendState =
	| { readonly status: 'waiting' }
	| { readonly status: 'sending'; readonly progress: number }
	| { readonly status: 'done'; readonly savedAs: string }
	| { readonly status: 'failed'; readonly error: ApiErrorCode };

export type SendItem = {
	readonly id: number;
	readonly name: string;
	readonly state: SendState;
};

export type LinkUploader = {
	readonly items: ReadonlyArray<SendItem>;
	// The link's password was refused: the line waits, with the file it was on back at its head.
	readonly isPasswordRejected: boolean;
	readonly add: (files: ReadonlyArray<File>) => void;
	readonly retry: (id: number) => void;
	// After the password is fixed: the line goes on from where it stopped.
	readonly resume: () => void;
};

const WAITING: SendState = { status: 'waiting' };

/**
 * The files someone sends through an upload link, one after the other: each asks the API for a
 * form (with the password, when the link has one), goes straight to storage, and is checked. The
 * page keeps no session, so everything rides on the link's token. A wrong password stops the line
 * at the first file, instead of failing every file in turn for the same reason. A file that never
 * reached the storage gives its upload back; one whose check failed for a moment is only checked
 * again on retry, without sending it twice.
 */
export function useLinkUploader(token: string, password: string): LinkUploader {
	const [items, setItems] = useState<ReadonlyArray<SendItem>>([]);
	const [isPasswordRejected, setIsPasswordRejected] = useState(false);
	const isPasswordRejectedRef = useRef(false);
	// Every file chosen, kept for a retry; the line holds the ids still to send, in order.
	const filesRef = useRef(new Map<number, File>());
	// The uploads whose bytes arrived and whose check may yet pass, by file.
	const sentUploadsRef = useRef(new Map<number, string>());
	const lineRef = useRef<number[]>([]);
	const nextIdRef = useRef(0);
	const isSendingRef = useRef(false);
	const passwordRef = useLatest(password);
	// Leaving the page stops the file on its way: nothing is left half sent in the background.
	const abortRef = useRef(new AbortController());

	// Made here, not once per hook: a remount (StrictMode does one in development) gets a fresh one.
	useEffect(() => {
		const controller = new AbortController();

		abortRef.current = controller;

		return () => controller.abort();
	}, []);

	function setState(id: number, state: SendState): void {
		setItems((current) => current.map((item) => (item.id === id ? { ...item, state } : item)));
	}

	async function send(id: number, file: File): Promise<SendState> {
		const sentUploadId = sentUploadsRef.current.get(id);

		if (sentUploadId !== undefined) {
			return check(id, sentUploadId);
		}

		return startAndSend(id, file);
	}

	async function startAndSend(id: number, file: File): Promise<SendState> {
		// The same checks as the drive's own uploads: a file the API would refuse never leaves. A link
		// takes only the known types, whatever the owner's own uploads take.
		const localFailure = checkBeforeUpload(file, false);
		const name = nodeNameSchema.safeParse(file.name);

		if (localFailure !== null) {
			return { status: 'failed', error: errorCodeOfLocalFailure(localFailure) };
		}

		if (!name.success) {
			return { status: 'failed', error: 'validation_failed' };
		}

		const startRequest = { name: name.data, sizeBytes: file.size, password: passwordRef.current === '' ? null : passwordRef.current };
		const ticket = await startLinkUpload(token, startRequest);

		if (!ticket.ok) {
			return { status: 'failed', error: ticket.error };
		}

		const onProgress = (progress: number): void => setState(id, { status: 'sending', progress });
		const sent = await sendToStorage({ ticket: ticket.data, file, onProgress, signal: abortRef.current.signal });

		if (!sent.ok) {
			// Best effort: an upload left behind is released anyway once its form expires.
			void discardLinkUpload(token, ticket.data.uploadId);

			return { status: 'failed', error: sent.error };
		}

		return check(id, ticket.data.uploadId);
	}

	async function check(id: number, uploadId: string): Promise<SendState> {
		const completed = await checkSentUpload(() => completeLinkUpload(token, uploadId), abortRef.current.signal);

		if (completed.ok) {
			sentUploadsRef.current.delete(id);

			return { status: 'done', savedAs: completed.data.name };
		}

		// A refused file is gone on the server: a retry sends it afresh.
		if (!isTransientCheckFailure(completed.error)) {
			sentUploadsRef.current.delete(id);

			return { status: 'failed', error: completed.error };
		}

		sentUploadsRef.current.set(id, uploadId);

		return { status: 'failed', error: completed.error };
	}

	// One at a time, in the order chosen; a file added meanwhile joins the end of the line.
	async function sendLine(): Promise<void> {
		if (isSendingRef.current || isPasswordRejectedRef.current) {
			return;
		}

		isSendingRef.current = true;

		for (let id = lineRef.current.shift(); id !== undefined; id = lineRef.current.shift()) {
			const file = filesRef.current.get(id);

			if (file === undefined) {
				continue;
			}

			setState(id, { status: 'sending', progress: 0 });

			const state = await send(id, file);
			const isWrongPassword = state.status === STATUS.failed && state.error === API_ERROR_CODE.share_password_invalid;

			if (isWrongPassword) {
				setState(id, WAITING);
				lineRef.current.unshift(id);
				isPasswordRejectedRef.current = true;
				setIsPasswordRejected(true);

				break;
			}

			setState(id, state);
		}

		isSendingRef.current = false;
	}

	function enqueue(id: number): void {
		lineRef.current.push(id);
	}

	function add(files: ReadonlyArray<File>): void {
		const added = files.map((file) => {
			nextIdRef.current += 1;
			filesRef.current.set(nextIdRef.current, file);
			enqueue(nextIdRef.current);

			return { id: nextIdRef.current, name: file.name, state: WAITING };
		});

		setItems((current) => [...current, ...added]);
		void sendLine();
	}

	function retry(id: number): void {
		setState(id, WAITING);
		enqueue(id);
		void sendLine();
	}

	function resume(): void {
		isPasswordRejectedRef.current = false;
		setIsPasswordRejected(false);
		void sendLine();
	}

	return { items, isPasswordRejected, add, retry, resume };
}
