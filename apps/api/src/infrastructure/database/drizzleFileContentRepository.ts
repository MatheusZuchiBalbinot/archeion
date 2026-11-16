import { and, desc, eq, inArray, lt, ne, notInArray, sql } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type { ContentRecord, FileContentRepository, FileContentState, UnreadContentQuery } from '../../application/contents/fileContentRepository';
import { STATUS } from '../../constants/archeion';
import type { StoredFile } from '../../domain/nodes/node';
import { isOutsideTrash } from './access';
import type { Database } from './database';
import { findOwnedFile, nodeColumns } from './nodeRows';
import { toStoredFile } from './rowMapping';
import { fileContents, fileVersions, nodes } from './schema';

// A ready file outside the trash: what the indexer reads.
const isReadyFile = and(eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), isOutsideTrash);
// Written as the partial index `nodes_unread_files_idx` says it, so the planner reads that index.
const isWaitingToBeRead = and(isReadyFile, sql`${nodes.contentReadKey} is distinct from ${nodes.storageKey}`);

export function createFileContentRepository(database: Database): FileContentRepository {
	return { listUnread, markUnreadableRead, save, findContent };

	// Two short reads instead of one join over every file: the files waiting to be read come from the
	// partial index that holds only them, the failures due from the one that holds only failures.
	async function listUnread(query: UnreadContentQuery): Promise<ReadonlyArray<StoredFile>> {
		const { contentTypes, retryFailedAfterSeconds, maxFailedReads, limit } = query;
		const waiting = await database
			.select(nodeColumns)
			.from(nodes)
			.where(and(isWaitingToBeRead, inArray(nodes.contentType, [...contentTypes])))
			// Newest first: a file just uploaded is searched for now, the backlog can wait.
			.orderBy(desc(nodes.updatedAt), desc(nodes.id))
			.limit(limit);

		if (waiting.length >= limit) {
			return waiting.map(toStoredFile);
		}

		const isFailureDue = and(
			eq(fileContents.status, 'failed'),
			lt(fileContents.indexedAt, sql`now() - make_interval(secs => ${retryFailedAfterSeconds})`),
			lt(fileContents.failedReads, maxFailedReads),
		);
		const isCurrentContent = and(eq(nodes.id, fileContents.nodeId), eq(nodes.storageKey, fileContents.storageKey));
		const failed = await database
			.select(nodeColumns)
			.from(fileContents)
			.innerJoin(nodes, isCurrentContent)
			.where(and(isFailureDue, isReadyFile))
			.orderBy(desc(nodes.updatedAt), desc(nodes.id))
			.limit(limit - waiting.length);

		return [...waiting, ...failed].map(toStoredFile);
	}

	// A file of a type nothing reads (a zip, a GIF) would otherwise wait in the queue for ever.
	async function markUnreadableRead(contentTypes: ReadonlyArray<string>): Promise<void> {
		await database
			.update(nodes)
			.set({ contentReadKey: sql`${nodes.storageKey}` })
			.where(and(isWaitingToBeRead, notInArray(nodes.contentType, [...contentTypes])));
	}

	// The reading and the mark of which content it came from, together: the key read, not the file's
	// current one, so content that changed during the read is read again.
	async function save({ file, result, sha256 }: ContentRecord): Promise<void> {
		const text = result.status === STATUS.ready ? result.text : '';
		const takenAt = result.status === STATUS.ready ? result.takenAt : null;
		const isFailure = result.status === STATUS.failed;
		const failedReads = isFailure ? 1 : 0;
		// Another failure of the same content adds to the count; a new content starts it over.
		const sameContentFailedReads = sql`case when ${fileContents.storageKey} = excluded.storage_key then ${fileContents.failedReads} + 1 else 1 end`;
		const values = { nodeId: file.id, ownerId: file.ownerId, storageKey: file.storageKey, status: result.status, text, takenAt, sha256, failedReads };
		const changes = {
			storageKey: values.storageKey,
			status: values.status,
			text,
			takenAt,
			sha256,
			failedReads: isFailure ? sameContentFailedReads : 0,
			indexedAt: sql`now()`,
		};

		// The text read of the content this one replaced goes to its version first, whatever this read
		// gave: a Word or PDF version is compared by it, and the row below no longer holds it.
		const isReplacedReading = and(
			eq(fileContents.nodeId, file.id),
			eq(fileContents.status, 'ready'),
			ne(fileContents.storageKey, file.storageKey),
			eq(fileVersions.fileId, fileContents.nodeId),
			eq(fileVersions.storageKey, fileContents.storageKey),
		);

		await database.transaction(async (transaction) => {
			await transaction
				.update(fileVersions)
				.set({ text: sql`${fileContents.text}` })
				.from(fileContents)
				.where(isReplacedReading);
			await transaction.insert(fileContents).values(values).onConflictDoUpdate({ target: fileContents.nodeId, set: changes });
			await transaction.update(nodes).set({ contentReadKey: file.storageKey }).where(eq(nodes.id, file.id));
		});
	}

	async function findContent(ownerId: UserId, fileId: NodeId): Promise<{ readonly file: StoredFile; readonly content: FileContentState } | null> {
		const file = await findOwnedFile(database, ownerId, fileId);

		if (file === null) {
			return null;
		}

		const isCurrent = and(eq(fileContents.nodeId, file.id), eq(fileContents.storageKey, file.storageKey));
		const [row] = await database.select({ status: fileContents.status, text: fileContents.text }).from(fileContents).where(isCurrent);

		return { file, content: toContentState(row) };
	}
}

function toContentState(row: { readonly status: 'ready' | 'unreadable' | 'failed'; readonly text: string } | undefined): FileContentState {
	if (row === undefined) {
		return { status: 'unread' };
	}

	return row.status === STATUS.ready ? { status: 'ready', text: row.text } : { status: row.status };
}
