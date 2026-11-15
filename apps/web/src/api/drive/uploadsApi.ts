import { z } from 'zod';

import {
	API_PATHS,
	fileSchema,
	fillPath,
	MIME_TYPE,
	uploadTicketSchema,
	type FileDto,
	type NameConflictChoice,
	type StartUploadRequest,
	type UploadTicket,
} from '@archeion/shared';

import { requestJson, type ApiResult } from '@/api/client';

export type SendToStorageInput = {
	readonly ticket: UploadTicket;
	readonly file: Blob;
	// From 0 to 1, as the bytes leave the browser.
	readonly onProgress: (fraction: number) => void;
	readonly signal: AbortSignal;
};

export type UploadTextInput = {
	readonly parentId: string;
	readonly name: string;
	readonly text: string;
	readonly onConflict: NameConflictChoice;
};

const noContentSchema = z.null();
const HTTP_SUCCESS_MIN = 200;
const HTTP_SUCCESS_MAX = 299;

export function startUpload(request: StartUploadRequest): Promise<ApiResult<UploadTicket>> {
	return requestJson({ method: 'POST', path: API_PATHS.uploads, schema: uploadTicketSchema, body: request });
}

// Aborting only stops waiting for the answer: the check may still finish on the server.
export function completeUpload(uploadId: string, signal?: AbortSignal): Promise<ApiResult<FileDto>> {
	const path = fillPath(API_PATHS.uploadComplete, { uploadId });

	return requestJson({ method: 'POST', path, schema: fileSchema, signal });
}

// A canceled upload gives its name, slot and bytes back at once. `not_found` once it became a file.
export function discardUpload(uploadId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.upload, { uploadId }), schema: noContentSchema });
}

/**
 * Text written in the app, sent as any upload is: a ticket, the bytes straight to storage, then the
 * API's check. Nothing cancels it once started: the one who writes waits for it.
 */
export async function uploadText({ parentId, name, text, onConflict }: UploadTextInput): Promise<ApiResult<FileDto>> {
	const blob = new Blob([text], { type: MIME_TYPE.plainText });
	const ticket = await startUpload({ parentId, name, sizeBytes: blob.size, onConflict });

	if (!ticket.ok) {
		return ticket;
	}

	const sent = await sendToStorage({ ticket: ticket.data, file: blob, onProgress: () => undefined, signal: new AbortController().signal });

	if (!sent.ok) {
		return sent;
	}

	return completeUpload(ticket.data.uploadId);
}

/**
 * Posts the file straight to storage with the ticket's form fields. XMLHttpRequest, not fetch:
 * fetch still has no dependable way to report upload progress. Never throws.
 */
export function sendToStorage(input: SendToStorageInput): Promise<ApiResult<null>> {
	return new Promise((resolve) => {
		const request = new XMLHttpRequest();
		const form = new FormData();

		for (const [name, value] of Object.entries(input.ticket.fields)) {
			form.append(name, value);
		}

		// The file goes last: the storage ignores any form field after it.
		form.append('file', input.file);

		function handleProgress(event: ProgressEvent): void {
			if (event.lengthComputable) {
				input.onProgress(event.loaded / event.total);
			}
		}

		function handleLoad(): void {
			const isAccepted = request.status >= HTTP_SUCCESS_MIN && request.status <= HTTP_SUCCESS_MAX;

			resolve(isAccepted ? { ok: true, data: null } : { ok: false, error: 'storage_rejected' });
		}

		function handleFailure(): void {
			resolve({ ok: false, error: 'network_error' });
		}

		function abortRequest(): void {
			request.abort();
		}

		// The signal can outlive the request (a page's, shared by every file it sends), so it lets go at the end.
		function stopListening(): void {
			input.signal.removeEventListener('abort', abortRequest);
		}

		request.upload.addEventListener('progress', handleProgress);
		request.addEventListener('load', handleLoad);
		request.addEventListener('error', handleFailure);
		request.addEventListener('abort', handleFailure);
		request.addEventListener('loadend', stopListening);
		input.signal.addEventListener('abort', abortRequest, { once: true });
		request.open('POST', input.ticket.url);
		request.send(form);
	});
}
