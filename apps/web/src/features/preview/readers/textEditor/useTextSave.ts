import { useQueryClient } from '@tanstack/react-query';

import type { FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { saveFileText, type SaveFileTextInput } from '@/api/drive/fileTextApi';
import { QUERY_KEYS } from '@/api/queryKeys';

/**
 * Saves new text into the file by its id, so the file keeps its id and the text it had becomes its
 * newest version, unless the file changed since the editor read it.
 */
export function useTextSave(): (input: SaveFileTextInput) => Promise<ApiResult<FileDto>> {
	const queryClient = useQueryClient();

	async function save(input: SaveFileTextInput): Promise<ApiResult<FileDto>> {
		const completed = await saveFileText(input);

		if (completed.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		}

		return completed;
	}

	return save;
}
