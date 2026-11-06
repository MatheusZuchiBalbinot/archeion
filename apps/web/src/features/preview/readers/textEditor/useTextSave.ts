import { useQueryClient } from '@tanstack/react-query';

import { MIME_TYPE, type FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { completeUpload, sendToStorage, startUpload } from '@/api/drive/uploadsApi';
import { QUERY_KEYS } from '@/api/queryKeys';

/**
 * Saves new text into a file the way any upload replaces one: the same name in the same folder,
 * so the file keeps its id and the text it had becomes its newest version.
 */
export function useTextSave(): (file: FileDto, text: string) => Promise<ApiResult<FileDto>> {
	const queryClient = useQueryClient();

	async function save(file: FileDto, text: string): Promise<ApiResult<FileDto>> {
		// A file always sits in a folder; the type allows null only because folders share it.
		if (file.parentId === null) {
			return { ok: false, error: 'not_found' };
		}

		const blob = new Blob([text], { type: MIME_TYPE.plainText });
		const ticket = await startUpload({ parentId: file.parentId, name: file.name, sizeBytes: blob.size, onConflict: 'replace' });

		if (!ticket.ok) {
			return ticket;
		}

		// Nothing cancels a save once started: the editor waits for it.
		const sent = await sendToStorage({ ticket: ticket.data, file: blob, onProgress: () => undefined, signal: new AbortController().signal });

		if (!sent.ok) {
			return sent;
		}

		const completed = await completeUpload(ticket.data.uploadId);

		if (completed.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		}

		return completed;
	}

	return save;
}
