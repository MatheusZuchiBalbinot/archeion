import type { FileDto } from '@archeion/shared';

import { saveFileText, type SaveFileTextInput } from '@/api/drive/fileTextApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutation } from '@/api/useApiMutation';

/**
 * By the file's id, so it keeps its id and the text it had becomes its newest version, unless the file changed since
 * the editor read it. The editor says why a save failed in its own status line.
 */
export function useTextSave(): ApiMutation<SaveFileTextInput, FileDto> {
	return useApiMutation({ call: saveFileText, invalidates: [QUERY_KEYS.folders], failureDisplay: 'inline' });
}
