import type { NodeId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import { ACCESS_QUIET_MS, type NodeEventLog } from '../shared/nodeEventLog';
import { openFolderLink, pathWithinSharedFolder, type SharedFolderScopeDependencies } from './sharedFolderScope';

export type DownloadFromFolderLinkDependencies = SharedFolderScopeDependencies & {
	readonly signer: DownloadUrlSigner;
	readonly history: NodeEventLog;
};

export type DownloadFromFolderLinkInput = {
	readonly token: string;
	readonly password: string | null;
	readonly fileId: NodeId;
};

export type DownloadFromFolderLink = (input: DownloadFromFolderLinkInput) => Promise<SignedDownload>;

/**
 * A download link of a few minutes for a file of the shared folder, at any depth. The file's history
 * tells its owner it was opened by link, one line per stretch of time. A file elsewhere in the drive
 * is the same 404 as a link that does not work.
 */
export function buildDownloadFromFolderLink(dependencies: DownloadFromFolderLinkDependencies): DownloadFromFolderLink {
	const { nodes, signer, history } = dependencies;

	return async function downloadFromFolderLink(input: DownloadFromFolderLinkInput): Promise<SignedDownload> {
		const shared = await openFolderLink(dependencies, input);
		const file = await nodes.findOwnedFile(shared.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found');
		}

		await pathWithinSharedFolder(nodes, shared, file.parentId);
		await history.recordAccess({ kind: 'link_opened', ownerId: shared.ownerId, nodeId: file.id, quietMs: ACCESS_QUIET_MS });

		return signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);
	};
}
