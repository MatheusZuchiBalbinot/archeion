import { FOLDER_LINK_PAGE_SIZE, type NodeId } from '@archeion/shared';

import type { DriveNode, Folder } from '../../domain/nodes/node';
import type { ListFolderChildren } from '../folders/listFolderChildren';
import { BY_NAME, WHOLE_FOLDER } from '../nodes/nodeRepository';
import { openFolderLink, pathWithinSharedFolder, type SharedFolderScopeDependencies } from './sharedFolderScope';

export type BrowseFolderLinkDependencies = SharedFolderScopeDependencies & {
	readonly listFolderChildren: ListFolderChildren;
};

export type BrowseFolderLinkInput = {
	readonly token: string;
	readonly password: string | null;
	// Null for the shared folder itself.
	readonly folderId: NodeId | null;
	readonly cursor: string | undefined;
};

export type BrowsedFolder = {
	readonly path: ReadonlyArray<Folder>;
	readonly items: ReadonlyArray<DriveNode>;
	readonly nextCursor: string | null;
};

export type BrowseFolderLink = (input: BrowseFolderLinkInput) => Promise<BrowsedFolder>;

/**
 * A shared folder, or one under it, as anyone holding the link sees it: by name, folders first, a
 * page at a time, the same listing its owner gets. Going from folder to folder is one visit. A wrong
 * password says so; anything else is the same 404.
 */
export function buildBrowseFolderLink(dependencies: BrowseFolderLinkDependencies): BrowseFolderLink {
	const { nodes, listFolderChildren } = dependencies;

	return async function browseFolderLink(input: BrowseFolderLinkInput): Promise<BrowsedFolder> {
		const shared = await openFolderLink(dependencies, input);
		const path = await pathWithinSharedFolder(nodes, shared, input.folderId ?? shared.folder.id);
		const listed = path.at(-1) ?? shared.folder;
		const listInput = {
			ownerId: shared.ownerId,
			folderId: listed.id,
			order: BY_NAME,
			filter: WHOLE_FOLDER,
			cursor: input.cursor,
			limit: FOLDER_LINK_PAGE_SIZE,
		};
		const page = await listFolderChildren(listInput);

		return { path, items: page.items, nextCursor: page.nextCursor };
	};
}
