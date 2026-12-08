import type pg from 'pg';

import { buildPurgeOldEvents, type HistoryPurges, type PurgeOldEvents } from '../application/activity/purgeOldEvents';
import type { AccountMailer } from '../application/auth/accountMailer';
import { buildIndexUnreadContents, type IndexUnreadContents } from '../application/contents/indexUnreadContents';
import { buildRunCopyJobs, type RunCopyJobs } from '../application/copies/runCopyJobs';
import type { RunDeliveries } from '../application/events/runDeliveries';
import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage } from '../application/files/fileStorage';
import { buildReleaseStaleUploads, type ReleaseStaleUploads } from '../application/files/releaseStaleUploads';
import type { UsageAudit } from '../application/operations/usageAudit';
import type { WorkerHeartbeats } from '../application/operations/workerHeartbeats';
import { buildRewindFolder } from '../application/rewind/rewindFolder';
import { buildRunRewindJobs, type RunRewindJobs } from '../application/rewind/runRewindJobs';
import { systemClock } from '../application/shared/clock';
import type { FailureLog } from '../application/shared/failureLog';
import type { ProductEvents } from '../application/shared/productEvents';
import { buildMoveToTrash } from '../application/trash/moveToTrash';
import { buildPurgeExpiredTrash, type PurgeExpiredTrash } from '../application/trash/purgeExpiredTrash';
import { buildPurgeObjectDeletions, type PurgeObjectDeletions } from '../application/trash/purgeObjectDeletions';
import { buildRestoreFromTrash } from '../application/trash/restoreFromTrash';
import { buildRestoreFileVersion } from '../application/versions/restoreFileVersion';
import { createFetchingContentReader } from '../infrastructure/contents/fetchingContentReader';
import { createRunAlone, type RunAlone } from '../infrastructure/database/advisoryLock';
import { createDatabase } from '../infrastructure/database/database';
import { buildEventDeliveries } from './eventDeliveries';
import { buildRepositories } from './repositories';

export type WorkerTaskDependencies = {
	readonly pool: pg.Pool;
	readonly storage: FileStorage;
	// How the indexer reaches a file's bytes: its own signer, never the one behind public downloads,
	// so its reads never go out through the download distribution nor count as downloads.
	readonly contentSigner: DownloadUrlSigner;
	// Where a history line a rewind could not write is told.
	readonly failureLog: FailureLog;
	// Where the account emails go: a mail server, or the log where there is none.
	readonly mailer: AccountMailer;
	readonly productEvents: ProductEvents;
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
	// Run on a timer: the next file of a folder's copy, if one waits.
	readonly runCopyJobs: RunCopyJobs;
	// Run on a timer: the oldest event delivery due, to its consumer (an email, a product event).
	readonly runDeliveries: RunDeliveries;
	// The daily cleanup in one worker at a time: every start and every day would otherwise run it in
	// each of them.
	readonly runCleanupAlone: RunAlone;
	readonly releaseStaleUploads: ReleaseStaleUploads;
	// In the daily cleanup: the owners whose usage counters no longer match their rows, for the logs.
	readonly findUsageDrift: UsageAudit['findDrift'];
	// Run on a timer: tells the health this worker is alive.
	readonly recordHeartbeat: WorkerHeartbeats['record'];
};

// Any number the app uses for no other advisory lock.
const DAILY_CLEANUP_LOCK_KEY = 7_202_611;

export function buildWorkerTasks(dependencies: WorkerTaskDependencies): WorkerTasks {
	const repositories = buildRepositories(createDatabase(dependencies.pool));
	const { deletionQueue, trash, albumOpenings, contents, transact, nodes, rewindReader, rewindJobs, copyItems, uploads } = repositories;
	// A rewind takes the steps a person can undo, the same use cases the API runs.
	const rewindSteps = {
		moveToTrash: buildMoveToTrash({ transact }),
		restoreFromTrash: buildRestoreFromTrash({ transact }),
		restoreFileVersion: buildRestoreFileVersion({ transact }),
	};
	const rewindFolder = buildRewindFolder({ nodes, reader: rewindReader, clock: systemClock, ...rewindSteps });
	const purgeDependencies = { deletionQueue, storage: dependencies.storage, failureLog: dependencies.failureLog };
	const reader = createFetchingContentReader(dependencies.contentSigner);
	const { failedSignIns, failedPasswordTries } = repositories;
	const { assistantConversations, accountLinks, accounts, domainEventPurge } = repositories;
	const historyPurges: HistoryPurges = {
		history: repositories.history,
		albumOpenings,
		failedSignIns,
		failedPasswordTries,
		assistantConversations,
		accountLinks,
		accounts,
		domainEvents: domainEventPurge,
	};

	return {
		purgeObjectDeletions: buildPurgeObjectDeletions(purgeDependencies),
		purgeExpiredTrash: buildPurgeExpiredTrash({ trash, transact }),
		purgeOldEvents: buildPurgeOldEvents(historyPurges),
		indexUnreadContents: buildIndexUnreadContents({ contents, reader }),
		runRewindJobs: buildRunRewindJobs({ jobs: rewindJobs, transact, rewindFolder }),
		runCopyJobs: buildRunCopyJobs({ copyItems, uploads, storage: dependencies.storage, transact }),
		runDeliveries: buildEventDeliveries(repositories, dependencies),
		runCleanupAlone: createRunAlone(dependencies.pool, DAILY_CLEANUP_LOCK_KEY),
		releaseStaleUploads: buildReleaseStaleUploads({ uploads }),
		findUsageDrift: () => repositories.usageAudit.findDrift(),
		recordHeartbeat: () => repositories.heartbeats.record(),
	};
}
