import type { NodeId, NodeName, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { CreateFolder } from '../folders/createFolder';

export interface SampleDrive {
	// Sample folders and files (documents, spreadsheets, photos, notes) into the given folder.
	write(ownerId: UserId, parentId: NodeId): Promise<void>;
}

export type StartWithSamplesDependencies = {
	readonly createFolder: CreateFolder;
	readonly samples: SampleDrive;
};

export type StartWithSamplesInput = {
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	// In the person's language: the web names it.
	readonly folderName: NodeName;
};

export type StartWithSamples = (input: StartWithSamplesInput) => Promise<Folder>;

/**
 * A new drive with something to try the app on: the samples go in a folder of their own, so they
 * leave for the trash in one go once they served their purpose.
 */
export function buildStartWithSamples({ createFolder, samples }: StartWithSamplesDependencies): StartWithSamples {
	return async function startWithSamples(input: StartWithSamplesInput): Promise<Folder> {
		const folder = await createFolder({ ownerId: input.ownerId, parentId: input.rootFolderId, name: input.folderName });

		await samples.write(input.ownerId, folder.id);

		return folder;
	};
}
