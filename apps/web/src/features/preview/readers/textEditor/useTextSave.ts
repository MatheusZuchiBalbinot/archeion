import { useQueryClient } from '@tanstack/react-query';

import type { FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { uploadText } from '@/api/drive/uploadsApi';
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

		const completed = await uploadText({ parentId: file.parentId, name: file.name, text, onConflict: 'replace' });

		if (completed.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		}

		return completed;
	}

	return save;
}
