import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { MAX_FILE_SIZE_BYTES, nodeNameSchema } from '@archeion/shared';

import type { ApiErrorCode } from '@/api/client';
import { completeLinkUpload, startLinkUpload } from '@/api/uploadLinksApi';
import { sendToStorage } from '@/api/uploadsApi';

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
	readonly add: (files: ReadonlyArray<File>) => void;
	readonly retry: (id: number) => void;
};

const WAITING: SendState = { status: 'waiting' };

/**
 * The files someone sends through an upload link, one after the other: each asks the API for a
 * form (with the password, when the link has one), goes straight to storage, and is checked. The
 * page keeps no session, so everything rides on the link's token.
 */
export function useLinkUploader(token: string, password: string): LinkUploader {
	const [items, setItems] = useState<ReadonlyArray<SendItem>>([]);
	// Every file chosen, kept for a retry; the line holds the ids still to send, in order.
	const filesRef = useRef(new Map<number, File>());
	const lineRef = useRef<number[]>([]);
	const nextIdRef = useRef(0);
	const isSendingRef = useRef(false);
	const passwordRef = useRef(password);
	// Leaving the page stops the file on its way: nothing is left half sent in the background.
	const abortRef = useRef(new AbortController());

	// The newest password for the files still in line, without restarting anything.
	useLayoutEffect(() => {
		passwordRef.current = password;
	}, [password]);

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
		const name = nodeNameSchema.safeParse(file.name);
		const isSizeAllowed = file.size > 0 && file.size <= MAX_FILE_SIZE_BYTES;

		if (!name.success) {
			return { status: 'failed', error: 'validation_failed' };
		}

		if (!isSizeAllowed) {
			return { status: 'failed', error: 'payload_too_large' };
		}

		const startRequest = { name: name.data, sizeBytes: file.size, password: passwordRef.current === '' ? null : passwordRef.current };
		const ticket = await startLinkUpload(token, startRequest);

		if (!ticket.ok) {
			return { status: 'failed', error: ticket.error };
		}

		const onProgress = (progress: number): void => setState(id, { status: 'sending', progress });
		const sent = await sendToStorage({ ticket: ticket.data, file, onProgress, signal: abortRef.current.signal });

		if (!sent.ok) {
			return { status: 'failed', error: sent.error };
		}

		const completed = await completeLinkUpload(token, ticket.data.uploadId);

		return completed.ok ? { status: 'done', savedAs: completed.data.name } : { status: 'failed', error: completed.error };
	}

	// One at a time, in the order chosen; a file added meanwhile joins the end of the line.
	async function sendLine(): Promise<void> {
		if (isSendingRef.current) {
			return;
		}

		isSendingRef.current = true;

		for (let id = lineRef.current.shift(); id !== undefined; id = lineRef.current.shift()) {
			const file = filesRef.current.get(id);

			if (file === undefined) {
				continue;
			}

			setState(id, { status: 'sending', progress: 0 });
			setState(id, await send(id, file));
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

	return { items, add, retry };
}
