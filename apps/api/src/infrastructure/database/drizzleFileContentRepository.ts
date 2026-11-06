import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type { ContentRecord, FileContentRepository, FileContentState, UnreadContentQuery } from '../../application/contents/fileContentRepository';
import { STATUS } from '../../constants/archeion';
import type { StoredFile } from '../../domain/nodes/node';
import { isOutsideTrash } from './access';
import type { Database } from './database';
import { findOwnedFile, nodeColumns } from './nodeRows';
import { toStoredFile } from './rowMapping';
import { fileContents, nodes } from './schema';

export function createFileContentRepository(database: Database): FileContentRepository {
	return { listUnread, save, findContent };

	async function listUnread(query: UnreadContentQuery): Promise<ReadonlyArray<StoredFile>> {
		const { contentTypes, retryFailedAfterSeconds, limit } = query;
		const isFailureDue = and(
			eq(fileContents.status, 'failed'),
			lt(fileContents.indexedAt, sql`now() - make_interval(secs => ${retryFailedAfterSeconds})`),
		);
		// Never read, read from content the file no longer has, or failed long enough ago.
		const isUnread = or(isNull(fileContents.nodeId), ne(fileContents.storageKey, nodes.storageKey), isFailureDue);
		const rows = await database
			.select(nodeColumns)
			.from(nodes)
			.leftJoin(fileContents, eq(fileContents.nodeId, nodes.id))
			.where(and(eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), isOutsideTrash, inArray(nodes.contentType, [...contentTypes]), isUnread))
			// Newest first: a file just uploaded is searched for now, the backlog can wait.
			.orderBy(desc(nodes.updatedAt), desc(nodes.id))
			.limit(limit);

		return rows.map(toStoredFile);
	}

	async function save({ file, result }: ContentRecord): Promise<void> {
		const text = result.status === STATUS.ready ? result.text : '';
		const takenAt = result.status === STATUS.ready ? result.takenAt : null;
		const values = { nodeId: file.id, ownerId: file.ownerId, storageKey: file.storageKey, status: result.status, text, takenAt };
		const changes = { storageKey: values.storageKey, status: values.status, text, takenAt, indexedAt: sql`now()` };

		await database.insert(fileContents).values(values).onConflictDoUpdate({ target: fileContents.nodeId, set: changes });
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
