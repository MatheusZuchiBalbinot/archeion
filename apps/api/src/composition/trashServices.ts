import { buildRewindFolder } from '../application/rewind/rewindFolder';
import { buildDeleteFromTrash } from '../application/trash/deleteFromTrash';
import { buildEmptyTrash } from '../application/trash/emptyTrash';
import { buildListTrash } from '../application/trash/listTrash';
import { buildMoveToTrash } from '../application/trash/moveToTrash';
import { buildRestoreFromTrash } from '../application/trash/restoreFromTrash';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type TrashServices = Pick<AppServices, 'moveToTrash' | 'listTrash' | 'restoreFromTrash' | 'emptyTrash' | 'deleteFromTrash'>;

// Taking a folder back in time is made of the steps the trash and the versions already take.
export type RewindSteps = Pick<AppServices, 'restoreFileVersion' | 'restoreFromTrash' | 'moveToTrash'>;

export function buildTrashServices(repositories: Repositories, adapters: Pick<Adapters, 'storage'>): TrashServices {
	const { trash, events, auditLog, deletionQueue } = repositories;
	const deletion = { trash, deletionQueue, storage: adapters.storage, auditLog };

	return {
		moveToTrash: buildMoveToTrash({ trash, events, auditLog }),
		listTrash: buildListTrash(trash),
		restoreFromTrash: buildRestoreFromTrash({ trash, events, auditLog }),
		emptyTrash: buildEmptyTrash(deletion),
		deleteFromTrash: buildDeleteFromTrash(deletion),
	};
}

export function buildRewindServices(repositories: Repositories, steps: RewindSteps): Pick<AppServices, 'rewindFolder'> {
	const { nodes, events, rewindReader } = repositories;
	const { restoreFileVersion, restoreFromTrash, moveToTrash } = steps;

	return { rewindFolder: buildRewindFolder({ nodes, reader: rewindReader, events, restoreFileVersion, restoreFromTrash, moveToTrash }) };
}
