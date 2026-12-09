import type { FolderBrowse, NodeId, PublicFolderEntry } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { browseFolderLink } from '@/api/links/folderLinksApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList } from '@/api/usePagedList';
import { STATUS } from '@/constants/archeion';

export type FolderBrowseState =
	| { status: 'loading' }
	// Expired, revoked, its password changed or the folder gone while the page was open: one failure.
	| { status: 'unavailable' }
	| { status: 'failed'; retry: () => void }
	| {
			status: 'ready';
			path: FolderBrowse['path'];
			items: ReadonlyArray<PublicFolderEntry>;
			hasMore: boolean;
			isLoadingMore: boolean;
			loadMore: () => void;
	  };

export type FolderBrowseInput = {
	readonly token: string;
	// The password the page was unlocked with; null for a link without one.
	readonly password: string | null;
	// Null for the shared folder itself.
	readonly folderId: NodeId | null;
};

export function useFolderBrowse({ token, password, folderId }: FolderBrowseInput): FolderBrowseState {
	const list = usePagedList({ queryKey: QUERY_KEYS.publicFolderBrowse(token, folderId), fetchPage: browsePage });

	function browsePage(cursor: string | null): Promise<ApiResult<FolderBrowse>> {
		return browseFolderLink(token, { password, folderId, cursor: cursor ?? undefined });
	}

	if (list.status === STATUS.loading) {
		return list;
	}

	if (list.status === STATUS.failed) {
		return list.refusal === null ? { status: 'failed', retry: list.retry } : { status: 'unavailable' };
	}

	const [first] = list.pages;

	if (first === undefined) {
		return { status: 'unavailable' };
	}

	return { ...list, path: first.path };
}
