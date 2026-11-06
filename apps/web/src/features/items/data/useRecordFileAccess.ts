import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { FileAccessKind, NodeId } from '@archeion/shared';

import { recordFileAccess } from '@/api/drive/filesApi';
import { QUERY_KEYS } from '@/api/queryKeys';

/**
 * Writes a view or a download into the file's history, and refreshes the history shown in the
 * details panel. A failure is left unsaid: the person viewed or downloaded the file all the same,
 * and only a history line is missing.
 */
export function useRecordFileAccess(): (fileId: NodeId, kind: FileAccessKind) => void {
	const queryClient = useQueryClient();

	return useCallback(
		(fileId: NodeId, kind: FileAccessKind) => {
			async function record(): Promise<void> {
				const recorded = await recordFileAccess(fileId, kind);

				if (!recorded.ok) {
					return;
				}

				await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.activity(fileId) });
			}

			void record();
		},
		[queryClient],
	);
}
