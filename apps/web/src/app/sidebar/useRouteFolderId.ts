import { useMatch } from 'react-router';

import { nodeIdSchema, type NodeId } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';

/**
 * The folder open on screen, read from the address; null at the root, on another page, or when the
 * address does not hold a valid id.
 */
export function useRouteFolderId(): NodeId | null {
	const folderMatch = useMatch(ROUTES.folder);
	const parsedId = nodeIdSchema.safeParse(folderMatch?.params.folderId);

	return parsedId.success ? parsedId.data : null;
}
