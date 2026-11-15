import type { NodeId, NodeName, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { CreateFolder } from '../folders/createFolder';
import type { DeleteFromTrash } from '../trash/deleteFromTrash';
import type { MoveToTrash } from '../trash/moveToTrash';

export interface SampleDrive {
	// Sample folders and files (documents, spreadsheets, photos, notes) into the given folder.
	write(ownerId: UserId, parentId: NodeId): Promise<void>;
}

export type StartWithSamplesDependencies = {
	readonly createFolder: CreateFolder;
	readonly moveToTrash: MoveToTrash;
	readonly deleteFromTrash: DeleteFromTrash;
	readonly samples: SampleDrive;
};

export type StartWithSamplesInput = {
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	// In the person's language: the web names it.
	readonly folderName: NodeName;
	readonly requestId: string;
};

export type StartWithSamples = (input: StartWithSamplesInput) => Promise<Folder>;

/**
 * A new drive with something to try the app on: the samples go in a folder of their own, so they
 * leave for the trash in one go once they served their purpose. A write that fails half way deletes
 * the folder for good: in the trash it would still hold its name and count on the quota for weeks,
 * and trying again would take the space twice.
 */
export function buildStartWithSamples({ createFolder, moveToTrash, deleteFromTrash, samples }: StartWithSamplesDependencies): StartWithSamples {
	return async function startWithSamples(input: StartWithSamplesInput): Promise<Folder> {
		const { ownerId, requestId } = input;
		const folder = await createFolder({ ownerId, parentId: input.rootFolderId, name: input.folderName });

		try {
			await samples.write(ownerId, folder.id);
		} catch (error) {
			const { batchId } = await moveToTrash({ ownerId, nodeId: folder.id, requestId });

			await deleteFromTrash({ ownerId, batchIds: [batchId], requestId });

			throw error;
		}

		return folder;
	};
}
