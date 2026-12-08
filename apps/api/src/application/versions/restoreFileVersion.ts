import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import type { EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { FileVersionRepository, VersionTarget } from './fileVersionRepository';

export type RestoreFileVersionDependencies = {
	readonly transact: Transact<VersionRestore>;
};

// What bringing a version back writes in one transaction: the contents swapped, and the event.
export type VersionRestore = {
	readonly versions: FileVersionRepository;
	readonly events: EventPublisher;
};

export type RestoreFileVersion = (target: VersionTarget) => Promise<StoredFile>;

// Nothing is lost: the content the file had becomes a version in turn.
export function buildRestoreFileVersion({ transact }: RestoreFileVersionDependencies): RestoreFileVersion {
	return async function restoreFileVersion(target: VersionTarget): Promise<StoredFile> {
		async function restoreWithEvent({ versions, events }: VersionRestore): Promise<StoredFile> {
			const file = await versions.restore(target);

			if (file === null) {
				throw new NotFoundError('Version not found');
			}

			await events.publish({ type: 'file_version_restored', ownerId: target.ownerId, fileId: file.id, folderId: file.parentId });

			return file;
		}

		return transact(target.ownerId, restoreWithEvent);
	};
}
