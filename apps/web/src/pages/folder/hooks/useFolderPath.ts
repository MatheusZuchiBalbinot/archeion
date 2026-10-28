import { useQuery } from '@tanstack/react-query';

import type { FolderDto, FolderPath } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { getFolderPath } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type FolderPathState =
	| { status: 'loading' }
	// From the root down to the folder itself, so `folder` is the last item.
	| { status: 'ready'; items: ReadonlyArray<FolderDto>; folder: FolderDto }
	| { status: 'notFound' }
	| { status: 'failed' };

export function useFolderPath(folderId: string): FolderPathState {
	const { data } = useQuery({ queryKey: QUERY_KEYS.folderPath(folderId), queryFn: () => getFolderPath(folderId) });

	return toFolderPathState(data);
}

function toFolderPathState(result: ApiResult<FolderPath> | undefined): FolderPathState {
	if (result === undefined) {
		return { status: 'loading' };
	}

	if (!result.ok) {
		return result.error === 'not_found' ? { status: 'notFound' } : { status: 'failed' };
	}

	const folder = result.data.items.at(-1);

	if (folder === undefined) {
		return { status: 'notFound' };
	}

	return { status: 'ready', items: result.data.items, folder };
}
