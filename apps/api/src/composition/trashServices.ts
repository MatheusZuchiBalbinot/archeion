import { buildGetRewindJob } from '../application/rewind/getRewindJob';
import { buildRequestRewind } from '../application/rewind/requestRewind';
import { buildRewindFolder, type RewindFolder } from '../application/rewind/rewindFolder';
import { buildCountTrashTypes } from '../application/trash/countTrashTypes';
import { buildDeleteFromTrash } from '../application/trash/deleteFromTrash';
import { buildEmptyTrash } from '../application/trash/emptyTrash';
import { buildListTrash } from '../application/trash/listTrash';
import { buildMoveManyToTrash } from '../application/trash/moveManyToTrash';
import { buildMoveToTrash } from '../application/trash/moveToTrash';
import { buildRestoreFromTrash } from '../application/trash/restoreFromTrash';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type TrashServices = Pick<
	AppServices,
	| 'moveToTrash'
	| 'moveManyToTrash'
	| 'listTrash'
	| 'countTrashTypes'
	| 'restoreFromTrash'
	| 'emptyTrash'
	| 'deleteFromTrash'
>;

// Taking a folder back in time is made of the steps the trash and the versions already take.
export type RewindSteps = Pick<AppServices, 'restoreFileVersion' | 'restoreFromTrash' | 'moveToTrash'>;

export type RewindServices = Pick<AppServices, 'requestRewind' | 'getRewindJob'> & {
	readonly rewindFolder: RewindFolder;
};

export function buildTrashServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'storage' | 'failureLog'>,
): TrashServices {
	const { trash, deletionQueue, transact } = repositories;
	const deletion = { transact, deletionQueue, storage: adapters.storage, failureLog: adapters.failureLog };

	return {
		moveToTrash: buildMoveToTrash({ transact }),
		moveManyToTrash: buildMoveManyToTrash({ transact }),
		listTrash: buildListTrash(trash),
		countTrashTypes: buildCountTrashTypes(trash),
		restoreFromTrash: buildRestoreFromTrash({ transact }),
		emptyTrash: buildEmptyTrash(deletion),
		deleteFromTrash: buildDeleteFromTrash(deletion),
	};
}

export function buildRewindServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'clock'>,
	steps: RewindSteps,
): RewindServices {
	const { nodes, rewindReader, rewindJobs } = repositories;
	const { restoreFileVersion, restoreFromTrash, moveToTrash } = steps;
	const rewindFolder = buildRewindFolder({
		nodes,
		reader: rewindReader,
		restoreFileVersion,
		restoreFromTrash,
		moveToTrash,
		clock: adapters.clock,
	});

	return {
		rewindFolder,
		requestRewind: buildRequestRewind({ jobs: rewindJobs, rewindFolder }),
		getRewindJob: buildGetRewindJob(rewindJobs),
	};
}
