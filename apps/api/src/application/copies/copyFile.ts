import { MAX_FILE_VERSIONS, NODE_KIND, type NodeId, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import type { CopyIdentities, PlannedFile } from '../../domain/copies/folderCopyPlan';
import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import { assertReserved, type ItemReservation, type UsageReservations } from '../account/usageReservations';
import { discardPending } from '../files/discardUpload';
import type { FileStorage } from '../files/fileStorage';
import type { MarkReadyInput, UploadRepository } from '../files/uploadRepository';
import type { DomainEvent, EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { CopySettings } from './copyPolicy';
import type { CopyableFile, CopyNodes, NamePlace, PlannedNodes } from './copyPorts';
import { freeCopyName, type OriginalName } from './freeCopyName';

// What a file's copy writes in the owner's transaction: the pending copy first, then, once its object
// is copied, the copy made ready as an upload is, with its event.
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

export type CopyFileCommand = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
};

export type CopyFile = (command: CopyFileCommand) => Promise<StoredFile>;

/**
 * A copy of the file beside it, as "name (2)", ready when this returns: its object is copied inside
 * storage. A copy that fails gives back its slot, its bytes and its object.
 */
export function buildCopyFile(dependencies: CopyFileDependencies): CopyFile {
	const { transact, storage, identities, settings } = dependencies;

	return async function copyFile(command: CopyFileCommand): Promise<StoredFile> {
		const pending = await transact(command.ownerId, (ports) => insertPendingCopy(ports, command));

		return completeOrDiscard(command.ownerId, pending);
	};

	async function insertPendingCopy({ copyNodes, reservations }: CopyFilePorts, { ownerId, fileId }: CopyFileCommand): Promise<PlannedFile> {
		const source = await copyNodes.findCopyableFile(ownerId, fileId);

		if (source === null) {
			throw new NotFoundError('File not found');
		}

		const { itemLimit, quotaBytes } = settings;
		const reservation: ItemReservation = { ownerId, itemLimit, quotaBytes, items: 1, sizeBytes: source.sizeBytes };

		const reserved = await reservations.reserve(reservation);

		assertReserved(reserved);

		const copy = await pendingCopyOf(copyNodes, ownerId, source);
		const planned: PlannedNodes = { ownerId, nodes: [copy], expiresInSeconds: settings.pendingExpiresInSeconds };

		await copyNodes.insertNodes(planned);

		return copy;
	}

	async function pendingCopyOf(copyNodes: CopyFilePorts['copyNodes'], ownerId: UserId, source: CopyableFile): Promise<PlannedFile> {
		const place: NamePlace = { ownerId, parentId: source.parentId };
		const original: OriginalName = { name: source.name, kind: NODE_KIND.file };
		const name = await freeCopyName(copyNodes, place, original);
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

async function readyWithEvent({ uploads, events }: CopyFilePorts, ownerId: UserId, pending: PlannedFile): Promise<StoredFile> {
	const markInput: MarkReadyInput = { ownerId, uploadId: pending.id, contentType: pending.contentType, maxVersions: MAX_FILE_VERSIONS };
	const marking = await uploads.markReady(markInput);

	// A copy replaces no file, so it is either ready or no longer pending.
	if (marking.status !== STATUS.ready) {
		throw new Error('The copy was no longer pending');
	}

	const { file } = marking.published;
	const copied: DomainEvent = { type: 'item_copied', ownerId, nodeId: file.id, folderId: file.parentId, name: file.name, copyJobId: null };

	await events.publish(copied);

	return file;
}
