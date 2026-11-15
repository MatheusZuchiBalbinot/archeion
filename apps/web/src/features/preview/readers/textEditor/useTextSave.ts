import { useQueryClient } from '@tanstack/react-query';

import type { FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { saveFileText } from '@/api/drive/fileTextApi';
import { QUERY_KEYS } from '@/api/queryKeys';

/**
 * Saves new text into the file by its id, so the file keeps its id and the text it had becomes its
 * newest version, wherever the file went since the editor opened.
 */
export function useTextSave(): (file: FileDto, text: string) => Promise<ApiResult<FileDto>> {
	const queryClient = useQueryClient();

	async function save(file: FileDto, text: string): Promise<ApiResult<FileDto>> {
		const completed = await saveFileText({ fileId: file.id, text });

		if (completed.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		}

		return completed;
	}

	return save;
}
