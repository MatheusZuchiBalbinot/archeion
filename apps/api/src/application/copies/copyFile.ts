import { MAX_FILE_VERSIONS, NODE_KIND, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import type { CopyIdentities, PlannedFile } from '../../domain/copies/folderCopyPlan';
import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import { discardPending } from '../files/discardUpload';
import type { FileStorage } from '../files/fileStorage';
import type { UploadRepository } from '../files/uploadRepository';
import type { EventPublisher } from '../shared/domainEvents';
import type { OwnedFile } from '../shared/ownedTarget';
import type { Transact } from '../shared/transact';
import { assertReserved, type UsageReservations } from '../shared/usageReservations';
import type { CopySettings } from './copyPolicy';
import type { CopyableFile, CopyNodes } from './copyPorts';
import { freeCopyName } from './freeCopyName';

// The pending copy first, then, once its object is copied, the copy made ready as an upload is.
export type CopyFilePorts = {
	readonly copyNodes: Pick<CopyNodes, 'findCopyableFile' | 'isNameTaken' | 'insertNodes'>;
	readonly reservations: UsageReservations;
	readonly uploads: UploadRepository;
	readonly events: EventPublisher;
};

export type CopyFileDependencies = {
	// A copy completes as an upload does: the same slot and bytes, given back the same way.
	readonly transact: Transact<CopyFilePorts>;
	readonly storage: Pick<FileStorage, 'copyPublished' | 'deletePublished'>;
	readonly identities: CopyIdentities;
	readonly settings: CopySettings;
};

export type CopyFile = (command: OwnedFile) => Promise<StoredFile>;

/**
 * Ready when this returns: the object is copied inside storage. A copy that fails gives back its slot, its bytes and
 * its object.
 */
export function buildCopyFile(dependencies: CopyFileDependencies): CopyFile {
	const { transact, storage, identities, settings } = dependencies;

	return async function copyFile(command: OwnedFile): Promise<StoredFile> {
		const pending = await transact(command.ownerId, (ports) => insertPendingCopy(ports, command));

		return completeOrDiscard(command.ownerId, pending);
	};

	async function insertPendingCopy(
		{ copyNodes, reservations }: CopyFilePorts,
		{ ownerId, fileId }: OwnedFile,
	): Promise<PlannedFile> {
		const source = await copyNodes.findCopyableFile(ownerId, fileId);

		if (source === null) {
			throw new NotFoundError('File not found');
		}

		const { itemLimit, quotaBytes } = settings;

		const reserved = await reservations.reserve({
			ownerId,
			itemLimit,
			quotaBytes,
			items: 1,
			sizeBytes: source.sizeBytes,
		});

		assertReserved(reserved);

		const copy = await pendingCopyOf(copyNodes, ownerId, source);

		await copyNodes.insertNodes({ ownerId, nodes: [copy], expiresInSeconds: settings.pendingExpiresInSeconds });

		return copy;
	}

	async function pendingCopyOf(
		copyNodes: CopyFilePorts['copyNodes'],
		ownerId: UserId,
		source: CopyableFile,
	): Promise<PlannedFile> {
		const name = await freeCopyName(
			copyNodes,
			{ ownerId, parentId: source.parentId },
			{ name: source.name, kind: NODE_KIND.file },
		);
		const { parentId, sizeBytes, contentType, storageKey: sourceStorageKey } = source;

		return {
			kind: NODE_KIND.file,
			id: identities.newNodeId(),
			parentId,
			name,
			sizeBytes,
			contentType,
			storageKey: identities.newStorageKey(),
			sourceStorageKey,
		};
	}

	async function completeOrDiscard(ownerId: UserId, pending: PlannedFile): Promise<StoredFile> {
		try {
			await storage.copyPublished(pending.sourceStorageKey, pending.storageKey);

			return await transact(ownerId, (ports) => readyWithEvent(ports, ownerId, pending));
		} catch (error) {
			// Gives the slot and the bytes back, and the object if it was copied: no row holds its key. A
			// copy made ready before the failure keeps its object.
			const hasDiscarded = await discardPending(transact, ownerId, pending.id);

			if (hasDiscarded) {
				await storage.deletePublished([pending.storageKey]);
			}

			throw error;
		}
	}
}

async function readyWithEvent(
	{ uploads, events }: CopyFilePorts,
	ownerId: UserId,
	pending: PlannedFile,
): Promise<StoredFile> {
	const marking = await uploads.markReady({
		ownerId,
		uploadId: pending.id,
		contentType: pending.contentType,
		maxVersions: MAX_FILE_VERSIONS,
	});

	// A copy replaces no file, so it is either ready or no longer pending.
	if (marking.status !== STATUS.ready) {
		throw new Error('The copy was no longer pending');
	}

	const { file } = marking.published;

	await events.publish({
		type: 'item_copied',
		ownerId,
		nodeId: file.id,
		folderId: file.parentId,
		name: file.name,
		copyJobId: null,
	});

	return file;
}
