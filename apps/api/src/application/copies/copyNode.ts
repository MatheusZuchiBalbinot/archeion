import {
	MAX_FILE_VERSIONS,
	MAX_FOLDER_COPY_ITEMS,
	MAX_ITEMS_PER_USER,
	NODE_KIND,
	USER_QUOTA_BYTES,
	type CopyJob,
	type NodeId,
	type UserId,
} from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder, StoredFile } from '../../domain/nodes/node';
import { newStorageKey } from '../../domain/nodes/storageKey';
import type { FileStorage } from '../files/fileStorage';
import type { MarkReadyInput, UploadRepository } from '../files/uploadRepository';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import { COPY_EXPIRES_IN_SECONDS } from './copyPolicy';
import type { CopyRepository, FolderCopy, NewFolderCopy, PendingCopy } from './copyRepository';

export type CopyNodeDependencies = {
	readonly copies: Pick<CopyRepository, 'createFileCopy'>;
	readonly nodes: Pick<NodeRepository, 'findOwnedNode'>;
	// A copy completes as an upload does: the same slot and bytes, made ready the same way.
	readonly uploads: Pick<UploadRepository, 'discard'>;
	readonly storage: Pick<FileStorage, 'copyPublished' | 'deletePublished'>;
	readonly transact: Transact<CopyCompletion>;
};

// What a copy that is there for the person writes in one transaction: the copy, and its event.
export type CopyCompletion = {
	readonly copies: CopyRepository;
	readonly uploads: UploadRepository;
	readonly events: EventPublisher;
};

export type CopyNodeInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type CopiedNode =
	{ readonly kind: 'file'; readonly file: StoredFile } | { readonly kind: 'folder'; readonly folder: Folder; readonly job: CopyJob };

export type CopyNode = (input: CopyNodeInput) => Promise<CopiedNode>;

/**
 * A copy beside the original, as "name (2)". A file's is ready when this returns: its object is
 * copied inside storage. A folder's is made at once with its subfolders, and the job copies its
 * files in the background, each appearing as it is ready.
 */
export function buildCopyNode(dependencies: CopyNodeDependencies): CopyNode {
	const { copies, nodes, uploads, storage, transact } = dependencies;

	return async function copyNode(input: CopyNodeInput): Promise<CopiedNode> {
		const node = await nodes.findOwnedNode(input.ownerId, input.nodeId);

		if (node === null) {
			throw new NotFoundError('Node not found');
		}

		if (node.kind === NODE_KIND.folder) {
			return copyFolder(input);
		}

		return { kind: 'file', file: await copyFile(input) };
	};

	async function copyFile({ ownerId, nodeId }: CopyNodeInput): Promise<StoredFile> {
		const limits = { itemLimit: MAX_ITEMS_PER_USER, quotaBytes: USER_QUOTA_BYTES, expiresInSeconds: COPY_EXPIRES_IN_SECONDS };
		const pending = await copies.createFileCopy({ ownerId, fileId: nodeId, storageKey: newStorageKey(), ...limits });

		return completeOrDiscard(ownerId, pending);
	}

	async function completeOrDiscard(ownerId: UserId, pending: PendingCopy): Promise<StoredFile> {
		try {
			await storage.copyPublished(pending.sourceStorageKey, pending.storageKey);

			return await transact(ownerId, (ports) => readyWithEvent(ports, ownerId, pending));
		} catch (error) {
			// Gives the slot and the bytes back, and the object if it was copied: no row holds its key. A
			// copy made ready before the failure keeps its object.
			const hasDiscarded = await uploads.discard(ownerId, pending.id);

			if (hasDiscarded) {
				await storage.deletePublished([pending.storageKey]);
			}

			throw error;
		}
	}

	async function copyFolder({ ownerId, nodeId }: CopyNodeInput): Promise<CopiedNode> {
		const limits = { itemLimit: MAX_ITEMS_PER_USER, quotaBytes: USER_QUOTA_BYTES, expiresInSeconds: COPY_EXPIRES_IN_SECONDS };
		const newCopy: NewFolderCopy = { ownerId, folderId: nodeId, maxItems: MAX_FOLDER_COPY_ITEMS, newStorageKey, ...limits };

		async function createWithEvent({ copies: copiesNow, events }: CopyCompletion): Promise<FolderCopy> {
			const copy = await copiesNow.createFolderCopy(newCopy);
			const { folder, job } = copy;

			await events.publish({ type: 'item_copied', ownerId, nodeId: folder.id, folderId: folderOf(folder), name: folder.name, copyJobId: job.id });

			return copy;
		}

		const copy = await transact(ownerId, createWithEvent);

		return { kind: 'folder', folder: copy.folder, job: copy.job };
	}
}

async function readyWithEvent({ uploads, events }: CopyCompletion, ownerId: UserId, pending: PendingCopy): Promise<StoredFile> {
	const markInput: MarkReadyInput = { ownerId, uploadId: pending.id, contentType: pending.contentType, maxVersions: MAX_FILE_VERSIONS };
	const published = await uploads.markReady(markInput);

	if (published === null) {
		throw new Error('The copy was no longer pending');
	}

	const { file } = published;

	await events.publish({ type: 'item_copied', ownerId, nodeId: file.id, folderId: file.parentId, name: file.name, copyJobId: null });

	return file;
}

// A copy sits beside its original, inside a folder: the root is never copied.
function folderOf(folder: Folder): NodeId {
	if (folder.parentId === null) {
		throw new Error('A copy always sits inside a folder');
	}

	return folder.parentId;
}
