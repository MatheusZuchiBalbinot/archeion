import { NODE_KIND, type CopyJob } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder, StoredFile } from '../../domain/nodes/node';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { OwnedNode } from '../shared/ownedTarget';
import type { CopyFile } from './copyFile';
import type { CopyFolder } from './copyFolder';

export type CopyNodeDependencies = {
	readonly nodes: Pick<NodeRepository, 'findOwnedNode'>;
	readonly copyFile: CopyFile;
	readonly copyFolder: CopyFolder;
};

export type CopiedNode =
	| { readonly kind: 'file'; readonly file: StoredFile }
	| { readonly kind: 'folder'; readonly folder: Folder; readonly job: CopyJob };

export type CopyNode = (input: OwnedNode) => Promise<CopiedNode>;

/**
 * A file's is ready when this returns; a folder's has its subfolders at once, and a job copies its files in the
 * background.
 */
export function buildCopyNode({ nodes, copyFile, copyFolder }: CopyNodeDependencies): CopyNode {
	return async function copyNode({ ownerId, nodeId }: OwnedNode): Promise<CopiedNode> {
		const node = await nodes.findOwnedNode(ownerId, nodeId);

		if (node === null) {
			throw new NotFoundError('Node not found');
		}

		if (node.kind === NODE_KIND.folder) {
			const { folder, job } = await copyFolder({ ownerId, folderId: nodeId });

			return { kind: NODE_KIND.folder, folder, job };
		}

		return { kind: NODE_KIND.file, file: await copyFile({ ownerId, fileId: nodeId }) };
	};
}
