import { NotFoundError } from '../../domain/errors';
import type { OwnedFile } from '../shared/ownedTarget';
import type { FileVersion, FileVersionRepository } from './fileVersionRepository';

export type ListFileVersions = (input: OwnedFile) => Promise<ReadonlyArray<FileVersion>>;

export function buildListFileVersions(versions: FileVersionRepository): ListFileVersions {
	return async function listFileVersions(input: OwnedFile): Promise<ReadonlyArray<FileVersion>> {
		const found = await versions.list(input.ownerId, input.fileId);

		if (found === null) {
			throw new NotFoundError('File not found');
		}

		return found;
	};
}
