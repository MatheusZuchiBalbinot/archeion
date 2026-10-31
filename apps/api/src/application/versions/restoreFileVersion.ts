import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { FileVersionRepository, VersionTarget } from './fileVersionRepository';

export type RestoreFileVersionDependencies = {
	readonly versions: FileVersionRepository;
	readonly events: NodeEventLog;
};

export type RestoreFileVersion = (target: VersionTarget) => Promise<StoredFile>;

// Nothing is lost: the content the file had becomes a version in turn.
export function buildRestoreFileVersion(dependencies: RestoreFileVersionDependencies): RestoreFileVersion {
	const { versions, events } = dependencies;

	return async function restoreFileVersion(target: VersionTarget): Promise<StoredFile> {
		const file = await versions.restore(target);

		if (file === null) {
			throw new NotFoundError('Version not found');
		}

		await events.record({ kind: 'updated', ownerId: target.ownerId, nodeId: file.id });

		return file;
	};
}
