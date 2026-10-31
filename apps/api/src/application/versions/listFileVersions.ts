import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { FileVersion, FileVersionRepository } from './fileVersionRepository';

export type ListFileVersionsInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
};

export type ListFileVersions = (input: ListFileVersionsInput) => Promise<ReadonlyArray<FileVersion>>;

export function buildListFileVersions(versions: FileVersionRepository): ListFileVersions {
	return async function listFileVersions(input: ListFileVersionsInput): Promise<ReadonlyArray<FileVersion>> {
		const found = await versions.list(input.ownerId, input.fileId);

		if (found === null) {
			throw new NotFoundError('File not found');
		}

		return found;
	};
}
