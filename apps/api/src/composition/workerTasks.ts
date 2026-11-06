import type pg from 'pg';

import { buildPurgeOldEvents, type PurgeOldEvents } from '../application/activity/purgeOldEvents';
import { buildIndexUnreadContents, type IndexUnreadContents } from '../application/contents/indexUnreadContents';
import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage } from '../application/files/fileStorage';
import { buildRewindFolder } from '../application/rewind/rewindFolder';
import { buildRunRewindJobs, type RunRewindJobs } from '../application/rewind/runRewindJobs';
import { buildMoveToTrash } from '../application/trash/moveToTrash';
import { buildPurgeExpiredTrash, type PurgeExpiredTrash } from '../application/trash/purgeExpiredTrash';
import { buildPurgeObjectDeletions, type PurgeObjectDeletions } from '../application/trash/purgeObjectDeletions';
import { buildRestoreFromTrash } from '../application/trash/restoreFromTrash';
import { buildRestoreFileVersion } from '../application/versions/restoreFileVersion';
import { createFetchingContentReader } from '../infrastructure/contents/fetchingContentReader';
import { createDatabase } from '../infrastructure/database/database';
import { bestEffortHistory, type FailureLog } from './bestEffortHistory';
import { buildRepositories } from './repositories';

export type WorkerTaskDependencies = {
	readonly pool: pg.Pool;
	readonly storage: FileStorage;
	// How the indexer reaches a file's bytes: its own signer, never the one behind public downloads,
	// so its reads never go out through the download distribution nor count as downloads.
	readonly contentSigner: DownloadUrlSigner;
	// Where a history line a rewind could not write is told.
	readonly failureLog: FailureLog;
};

// The background work the worker runs: the cleanup when it starts and once a day, and the content
// indexer in rounds.
export type WorkerTasks = {
	readonly purgeObjectDeletions: PurgeObjectDeletions;
	readonly purgeExpiredTrash: PurgeExpiredTrash;
	readonly purgeOldEvents: PurgeOldEvents;
	// Run on a timer: reads the content of files not read yet, for the search and the assistant.
	readonly indexUnreadContents: IndexUnreadContents;
	// Run on a timer: the oldest confirmed rewind, if one waits.
	readonly runRewindJobs: RunRewindJobs;
};

export function buildWorkerTasks(dependencies: WorkerTaskDependencies): WorkerTasks {
	const repositories = buildRepositories(createDatabase(dependencies.pool));
	const { deletionQueue, trash, albumOpenings, contents, transact, versions, nodes, rewindReader, rewindJobs } = repositories;
	const events = bestEffortHistory(repositories.events, dependencies.failureLog);
	// A rewind takes the steps a person can undo, the same use cases the API runs.
	const rewindSteps = {
		moveToTrash: buildMoveToTrash({ transact, events }),
		restoreFromTrash: buildRestoreFromTrash({ transact, events }),
		restoreFileVersion: buildRestoreFileVersion({ versions, events }),
	};
	const rewindFolder = buildRewindFolder({ nodes, reader: rewindReader, events, ...rewindSteps });
	const purgeDependencies = { deletionQueue, storage: dependencies.storage };
	const reader = createFetchingContentReader(dependencies.contentSigner);

	return {
		purgeObjectDeletions: buildPurgeObjectDeletions(purgeDependencies),
		purgeExpiredTrash: buildPurgeExpiredTrash({ trash }),
		purgeOldEvents: buildPurgeOldEvents({ events: repositories.events, albumOpenings, failedSignIns: repositories.failedSignIns }),
		indexUnreadContents: buildIndexUnreadContents({ contents, reader }),
		runRewindJobs: buildRunRewindJobs({ jobs: rewindJobs, rewindFolder }),
	};
}
