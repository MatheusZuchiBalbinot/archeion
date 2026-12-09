import { NODE_KIND, type CopyJob, type UserId } from '@archeion/shared';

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
import type { EventPublisher } from '../shared/domainEvents';
import type { OwnedFolder } from '../shared/ownedTarget';
import type { Transact } from '../shared/transact';
import { assertReserved, type UsageReservations } from '../shared/usageReservations';
import type { CopySettings } from './copyPolicy';
import type { CopyJobs, CopyNodes, NamePlace } from './copyPorts';
import { freeCopyName } from './freeCopyName';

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

export type FolderCopy = {
	readonly folder: Folder;
	readonly job: CopyJob;
};

export type CopyFolder = (command: OwnedFolder) => Promise<FolderCopy>;

/**
 * Made at once with its subfolders; its files wait, pending, for the job that copies them. All or nothing: someone
 * else's folder, the root, one too large or past the account's limits changes nothing.
 */
export function buildCopyFolder({ transact, identities, settings }: CopyFolderDependencies): CopyFolder {
	return function copyFolder(command: OwnedFolder): Promise<FolderCopy> {
		return transact(command.ownerId, (ports) => copyInTransaction(ports, command));
	};

	async function copyInTransaction(ports: CopyFolderPorts, { ownerId, folderId }: OwnedFolder): Promise<FolderCopy> {
		const { copyNodes, copyJobs, events } = ports;
		const tree = await copyNodes.readFolderTree({ ownerId, folderId, maxItems: settings.maxFolderItems });

		if (tree === null) {
			throw new NotFoundError('Folder not found');
		}

		// Before the root check: a root too large is refused as too large.
		assertWithinItemLimit(tree, settings.maxFolderItems);

		const destinationId = copyDestination(tree);

		await reserveFor(ports.reservations, ownerId, tree);

		const folder = await insertCopyFolder(copyNodes, { ownerId, parentId: destinationId }, tree.source);
		const plan = planFolderCopy(tree, folder.id, identities);
		const job = await copyJobs.create(ownerId, plan.files.length);

		await copyNodes.insertNodes({ ownerId, nodes: plan.nodes, expiresInSeconds: settings.pendingExpiresInSeconds });
		await copyJobs.addItems(job.id, plan.files);

		await events.publish({
			type: 'item_copied',
			ownerId,
			nodeId: folder.id,
			folderId: destinationId,
			name: folder.name,
			copyJobId: job.id,
		});

		return { folder, job };
	}

	// A slot for the new folder and each item in it, and the bytes of its files.
	async function reserveFor(reservations: UsageReservations, ownerId: UserId, tree: FolderTree): Promise<void> {
		const { itemLimit, quotaBytes } = settings;

		const reserved = await reservations.reserve({
			ownerId,
			itemLimit,
			quotaBytes,
			items: copiedItemCount(tree),
			sizeBytes: copiedBytes(tree),
		});

		assertReserved(reserved);
	}
}

async function insertCopyFolder(copyNodes: CopyNodes, place: NamePlace, source: SourceFolder): Promise<Folder> {
	const name = await freeCopyName(copyNodes, place, { name: source.name, kind: NODE_KIND.folder });

	return copyNodes.insertFolder({ ...place, name, color: source.color });
}
