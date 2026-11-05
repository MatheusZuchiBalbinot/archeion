import type pg from 'pg';

import { buildPurgeOldEvents, type PurgeOldEvents } from '../application/activity/purgeOldEvents';
import { buildIndexUnreadContents, type IndexUnreadContents } from '../application/contents/indexUnreadContents';
import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage } from '../application/files/fileStorage';
import { buildPurgeExpiredTrash, type PurgeExpiredTrash } from '../application/trash/purgeExpiredTrash';
import { buildPurgeObjectDeletions, type PurgeObjectDeletions } from '../application/trash/purgeObjectDeletions';
import { createFetchingContentReader } from '../infrastructure/contents/fetchingContentReader';
import { createDatabase } from '../infrastructure/database/database';
import { buildRepositories } from './repositories';

export type StartupTaskDependencies = {
	readonly pool: pg.Pool;
	readonly storage: FileStorage;
	// How the indexer reaches a file's bytes: its own signer, never the one behind public downloads,
	// so its reads never go out through the download distribution nor count as downloads.
	readonly contentSigner: DownloadUrlSigner;
};

// The background work the worker runs: the cleanup when it starts and once a day, and the content
// indexer in rounds.
export type StartupTasks = {
	readonly purgeObjectDeletions: PurgeObjectDeletions;
	readonly purgeExpiredTrash: PurgeExpiredTrash;
	readonly purgeOldEvents: PurgeOldEvents;
	// Run on a timer: reads the content of files not read yet, for the search and the assistant.
	readonly indexUnreadContents: IndexUnreadContents;
};

export function buildStartupTasks(dependencies: StartupTaskDependencies): StartupTasks {
	const { deletionQueue, trash, events, albumOpenings, contents } = buildRepositories(createDatabase(dependencies.pool));
	const purgeDependencies = { deletionQueue, storage: dependencies.storage };
	const reader = createFetchingContentReader(dependencies.contentSigner);

	return {
		purgeObjectDeletions: buildPurgeObjectDeletions(purgeDependencies),
		purgeExpiredTrash: buildPurgeExpiredTrash({ ...purgeDependencies, trash }),
		purgeOldEvents: buildPurgeOldEvents(events, albumOpenings),
		indexUnreadContents: buildIndexUnreadContents({ contents, reader }),
	};
}
