import { and, count, desc, eq, ilike, notExists, or, sql } from 'drizzle-orm';

import { documentKindSchema, type NodeId, type UserId } from '@archeion/shared';

import type { ExtractedFields } from '../../application/documents/extractedFields';
import type {
	FileFieldsRepository,
	StoredFields,
	UnreadDocuments,
} from '../../application/documents/fileFieldsRepository';
import { STATUS } from '../../constants/archeion';
import type { StoredFile } from '../../domain/nodes/node';
import { isVisible, ownedBy, reachableBy } from './access';
import type { Database } from './database';
import { firstRow, toNodeId } from './rowMapping';
import { fileContents, fileFieldFailures, fileFields, nodes } from './schema';

// A document says what it is near its start; scanning further only costs time.
const HINT_SCAN_CHARACTERS = 4000;

export const fieldsColumns = {
	documentKind: fileFields.documentKind,
	amountCents: fileFields.amountCents,
	currency: fileFields.currency,
	documentDate: fileFields.documentDate,
	dueDate: fileFields.dueDate,
	counterparty: fileFields.counterparty,
	extractedAt: fileFields.extractedAt,
};

export type FieldsRow = {
	readonly documentKind: string;
	readonly amountCents: number | null;
	readonly currency: string | null;
	readonly documentDate: string | null;
	readonly dueDate: string | null;
	readonly counterparty: string | null;
	readonly extractedAt: Date;
};

// Read with the content they were read from: a new version of the file leaves them out.
export const isCurrentFields = and(eq(fileFields.nodeId, nodes.id), eq(fileFields.storageKey, nodes.storageKey));
// An unusable answer counts for the content it was given for, and no longer once the file changes.
const isCurrentFailure = and(
	eq(fileFieldFailures.nodeId, nodes.id),
	eq(fileFieldFailures.storageKey, nodes.storageKey),
);

export function createFileFieldsRepository(database: Database): FileFieldsRepository {
	return { save, markUnusable, findCurrent, listUnread };

	async function save(file: StoredFile, fields: ExtractedFields): Promise<StoredFields> {
		const values = { nodeId: file.id, ownerId: file.ownerId, storageKey: file.storageKey, ...fields };
		const replacement = {
			target: fileFields.nodeId,
			set: { ...fields, storageKey: file.storageKey, extractedAt: sql`now()` },
		};
		const row = firstRow(
			await database.insert(fileFields).values(values).onConflictDoUpdate(replacement).returning(fieldsColumns),
			'Saving the fields',
		);

		return toStoredFields(row);
	}

	async function markUnusable(file: StoredFile): Promise<void> {
		const replacement = {
			target: fileFieldFailures.nodeId,
			set: { storageKey: file.storageKey, failedAt: sql`now()` },
		};

		await database
			.insert(fileFieldFailures)
			.values({ nodeId: file.id, storageKey: file.storageKey })
			.onConflictDoUpdate(replacement);
	}

	async function findCurrent(ownerId: UserId, fileId: NodeId): Promise<StoredFields | null> {
		const [row] = await database
			.select(fieldsColumns)
			.from(fileFields)
			.innerJoin(nodes, isCurrentFields)
			.where(and(eq(fileFields.nodeId, fileId), ownedBy(ownerId, fileFields.ownerId)));

		return row === undefined ? null : toStoredFields(row);
	}

	async function listUnread(ownerId: UserId, hints: ReadonlyArray<string>, limit: number): Promise<UnreadDocuments> {
		const hasHint = or(
			...hints.map((hint) => ilike(sql`left(${fileContents.text}, ${HINT_SCAN_CHARACTERS})`, `%${hint}%`)),
		);
		const isUnread = and(
			reachableBy(ownerId),
			isVisible,
			eq(fileContents.status, STATUS.ready),
			hasHint,
			notExists(database.select({ id: fileFields.nodeId }).from(fileFields).where(isCurrentFields)),
			notExists(database.select({ id: fileFieldFailures.nodeId }).from(fileFieldFailures).where(isCurrentFailure)),
		);

		// A new builder each time: Drizzle's builders change in place, and the list's limit would cut the count.
		function candidates() {
			return database
				.select({ id: nodes.id })
				.from(nodes)
				.innerJoin(fileContents, and(eq(fileContents.nodeId, nodes.id), eq(fileContents.storageKey, nodes.storageKey)))
				.where(isUnread);
		}

		const [rows, counts] = await Promise.all([
			candidates().orderBy(desc(nodes.updatedAt), desc(nodes.id)).limit(limit),
			database.select({ total: count() }).from(candidates().as('candidates')),
		]);

		return { fileIds: rows.map((row) => toNodeId(row.id)), total: firstRow(counts, 'Counting the unread files').total };
	}
}

export function toStoredFields(row: FieldsRow): StoredFields {
	return { ...row, documentKind: documentKindSchema.parse(row.documentKind) };
}
