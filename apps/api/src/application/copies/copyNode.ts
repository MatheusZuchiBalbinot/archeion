import { NODE_KIND, type CopyJob, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder, StoredFile } from '../../domain/nodes/node';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { CopyFile, CopyFileCommand } from './copyFile';
import type { CopyFolder, CopyFolderCommand } from './copyFolder';

export type CopyNodeDependencies = {
	readonly nodes: Pick<NodeRepository, 'findOwnedNode'>;
	readonly copyFile: CopyFile;
	readonly copyFolder: CopyFolder;
};

export type CopyNodeInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type CopiedNode =
	{ readonly kind: 'file'; readonly file: StoredFile } | { readonly kind: 'folder'; readonly folder: Folder; readonly job: CopyJob };

export type CopyNode = (input: CopyNodeInput) => Promise<CopiedNode>;

/**
 * A copy beside the original, as "name (2)". A file's is ready when this returns; a folder's is made
 * at once with its subfolders, and a job copies its files in the background.
 */
export function buildCopyNode({ nodes, copyFile, copyFolder }: CopyNodeDependencies): CopyNode {
	return async function copyNode({ ownerId, nodeId }: CopyNodeInput): Promise<CopiedNode> {
		const node = await nodes.findOwnedNode(ownerId, nodeId);

		if (node === null) {
			throw new NotFoundError('Node not found');
		}

		if (node.kind === NODE_KIND.folder) {
			const folderCommand: CopyFolderCommand = { ownerId, folderId: nodeId };
			const { folder, job } = await copyFolder(folderCommand);

			return { kind: NODE_KIND.folder, folder, job };
		}

		const fileCommand: CopyFileCommand = { ownerId, fileId: nodeId };

		return { kind: NODE_KIND.file, file: await copyFile(fileCommand) };
	};
}
