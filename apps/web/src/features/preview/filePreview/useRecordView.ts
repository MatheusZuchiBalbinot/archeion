import { useEffect } from 'react';

import type { NodeId } from '@archeion/shared';

import { useRecordFileAccess } from '@/features/items/data/useRecordFileAccess';

// Each file shown goes into its history as viewed; the API keeps one line per stretch of time.
export function useRecordView(fileId: NodeId | null): void {
	const recordAccess = useRecordFileAccess();

	useEffect(() => {
		if (fileId === null) {
			return;
		}

		recordAccess(fileId, 'viewed');
	}, [fileId, recordAccess]);
}
