import { NODE_KIND, type CopyJob, type NodeId, type UserId } from '@archeion/shared';

import { planFolderCopy, type CopyIdentities } from '../../domain/copies/folderCopyPlan';
import {
	assertWithinItemLimit,
	copiedBytes,
	copiedItemCount,
	copyDestination,
	type FolderTree,
	type SourceFolder,
} from '../../domain/copies/folderTree';
import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import { assertReserved, type ItemReservation, type UsageReservations } from '../account/usageReservations';
import type { DomainEvent, EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { CopySettings } from './copyPolicy';
import type { CopyJobs, CopyNodes, FolderTreeQuery, NamePlace, NewFolder, PlannedNodes } from './copyPorts';
import { freeCopyName, type OriginalName } from './freeCopyName';

// What a folder's copy writes in the owner's transaction.
export type CopyFolderPorts = {
	readonly copyNodes: CopyNodes;
	readonly copyJobs: Pick<CopyJobs, 'create' | 'addItems'>;
	readonly reservations: UsageReservations;
	readonly events: EventPublisher;
};

export type CopyFolderDependencies = {
	readonly transact: Transact<CopyFolderPorts>;
	readonly identities: CopyIdentities;
	readonly settings: CopySettings;
};

export type CopyFolderCommand = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
};

export type FolderCopy = {
	readonly folder: Folder;
	readonly job: CopyJob;
};

export type CopyFolder = (command: CopyFolderCommand) => Promise<FolderCopy>;

/**
 * A copy of the folder beside it, as "name (2)", made at once with its subfolders; its files wait,
 * pending, for the job that copies them in the background. All or nothing: a folder of someone else,
 * the root, one too large or past the account's limits changes nothing.
 */
export function buildCopyFolder({ transact, identities, settings }: CopyFolderDependencies): CopyFolder {
	return function copyFolder(command: CopyFolderCommand): Promise<FolderCopy> {
		return transact(command.ownerId, (ports) => copyInTransaction(ports, command));
	};

	async function copyInTransaction(ports: CopyFolderPorts, { ownerId, folderId }: CopyFolderCommand): Promise<FolderCopy> {
		const { copyNodes, copyJobs, events } = ports;
		const treeQuery: FolderTreeQuery = { ownerId, folderId, maxItems: settings.maxFolderItems };
		const tree = await copyNodes.readFolderTree(treeQuery);

		if (tree === null) {
			throw new NotFoundError('Folder not found');
		}

		// The size before the root: a root too large is refused as too large.
		assertWithinItemLimit(tree, settings.maxFolderItems);

		const destinationId = copyDestination(tree);

		await reserveFor(ports.reservations, ownerId, tree);

		const place: NamePlace = { ownerId, parentId: destinationId };
		const folder = await insertCopyFolder(copyNodes, place, tree.source);
		const plan = planFolderCopy(tree, folder.id, identities);
		const job = await copyJobs.create(ownerId, plan.files.length);
		const planned: PlannedNodes = { ownerId, nodes: plan.nodes, expiresInSeconds: settings.pendingExpiresInSeconds };

		await copyNodes.insertNodes(planned);
		await copyJobs.addItems(job.id, plan.files);
		const copied: DomainEvent = { type: 'item_copied', ownerId, nodeId: folder.id, folderId: destinationId, name: folder.name, copyJobId: job.id };

		await events.publish(copied);

		return { folder, job };
	}

	// A slot for the new folder and each item in it, and the bytes of its files.
	async function reserveFor(reservations: UsageReservations, ownerId: UserId, tree: FolderTree): Promise<void> {
		const { itemLimit, quotaBytes } = settings;
		const reservation: ItemReservation = { ownerId, itemLimit, quotaBytes, items: copiedItemCount(tree), sizeBytes: copiedBytes(tree) };

		const reserved = await reservations.reserve(reservation);

		assertReserved(reserved);
	}
}

async function insertCopyFolder(copyNodes: CopyNodes, place: NamePlace, source: SourceFolder): Promise<Folder> {
	const original: OriginalName = { name: source.name, kind: NODE_KIND.folder };
	const name = await freeCopyName(copyNodes, place, original);
	const newFolder: NewFolder = { ...place, name, color: source.color };

	return copyNodes.insertFolder(newFolder);
}
