import type { NodeId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import { openPublicLink } from '../links/publicLink';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { FolderLinkRepository, SharedFolder } from './folderLinkRepository';

// Within this long of a counted opening, going through the shared folder is the same visit: each
// folder opened and each file downloaded asks again, and none of those is a new visit.
const FOLDER_LINK_VISIT_QUIET_MS = 30 * 60 * 1000;

export type SharedFolderScopeDependencies = {
	readonly folderLinks: FolderLinkRepository;
	readonly passwords: PasswordHasher;
	readonly nodes: NodeRepository;
};

export type LinkOpening = {
	readonly token: string;
	readonly password: string | null;
};

/**
 * The link behind a token, with its password, and the visit counted, in the statement that checks
 * it still works: one revoked since it was read hands out nothing.
 */
export async function openFolderLink(dependencies: SharedFolderScopeDependencies, opening: LinkOpening): Promise<SharedFolder> {
	const { folderLinks, passwords } = dependencies;
	const find = (tokenHash: string): Promise<SharedFolder | null> => folderLinks.findShared(tokenHash);
	const shared = await openPublicLink({ find, passwords, token: opening.token, password: opening.password });
	const isWorking = await folderLinks.recordAccess(shared.linkId, FOLDER_LINK_VISIT_QUIET_MS);

	if (!isWorking) {
		throw new NotFoundError('Link not found');
	}

	return shared;
}

/**
 * The folders from the shared one down to this one, when it is the shared one or lies under it,
 * outside the trash. Anything else of the owner's drive is the same 404 as a link that does not work:
 * the link opens its folder and nothing above or beside it.
 */
export async function pathWithinSharedFolder(nodes: NodeRepository, shared: SharedFolder, folderId: NodeId): Promise<ReadonlyArray<Folder>> {
	const ancestry = await nodes.listAncestry(shared.ownerId, folderId);
	const start = ancestry.findIndex((folder) => folder.id === shared.folder.id);

	if (start === -1) {
		throw new NotFoundError('Folder not found');
	}

	return ancestry.slice(start);
}
