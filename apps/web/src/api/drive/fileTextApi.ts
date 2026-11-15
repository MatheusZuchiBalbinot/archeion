import { API_PATHS, fillPath, MIME_TYPE, uploadTicketSchema, type FileDto, type StartFileUploadRequest } from '@archeion/shared';

import { requestJson, type ApiResult } from '@/api/client';
import { completeUpload, sendToStorage } from '@/api/drive/uploadsApi';

export type SaveFileTextInput = {
	readonly fileId: string;
	// The file's `updatedAt` when the text was read: a file changed since answers version_conflict.
	readonly baseUpdatedAt: string;
	readonly text: string;
};

/**
 * Text written in the editor as the new content of the file it came from, aimed at the file by its
 * id: a rename or a move meanwhile changes nothing, and no other file ever takes the text.
 */
export async function saveFileText({ fileId, baseUpdatedAt, text }: SaveFileTextInput): Promise<ApiResult<FileDto>> {
	const blob = new Blob([text], { type: MIME_TYPE.plainText });
	const request: StartFileUploadRequest = { sizeBytes: blob.size, baseUpdatedAt };
	const path = fillPath(API_PATHS.fileUploads, { fileId });
	const ticket = await requestJson({ method: 'POST', path, schema: uploadTicketSchema, body: request });

	if (!ticket.ok) {
		return ticket;
	}

	const sendInput = { ticket: ticket.data, file: blob, onProgress: () => undefined, signal: new AbortController().signal };
	const sent = await sendToStorage(sendInput);

	if (!sent.ok) {
		return sent;
	}

	return completeUpload(ticket.data.uploadId);
}
