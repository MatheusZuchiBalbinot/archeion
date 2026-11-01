import { and, eq } from 'drizzle-orm';

import { documentKindSchema, type NodeId, type UserId } from '@archeion/shared';

import type { ExtractedFields } from '../../application/documents/extractedFields';
import type { FileFieldsRepository, StoredFields } from '../../application/documents/fileFieldsRepository';
import type { StoredFile } from '../../domain/nodes/node';
import type { Database } from './database';
import { fileFields, nodes } from './schema';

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

export function createFileFieldsRepository(database: Database): FileFieldsRepository {
	return { save, findCurrent };

	async function save(file: StoredFile, fields: ExtractedFields): Promise<StoredFields> {
		const values = { nodeId: file.id, ownerId: file.ownerId, storageKey: file.storageKey, ...fields };
		const replacement = { target: fileFields.nodeId, set: { ...fields, storageKey: file.storageKey, extractedAt: new Date() } };
		const [row] = await database.insert(fileFields).values(values).onConflictDoUpdate(replacement).returning(fieldsColumns);

		if (row === undefined) {
			throw new Error('Saving the fields returned no row');
		}

		return toStoredFields(row);
	}

	async function findCurrent(ownerId: UserId, fileId: NodeId): Promise<StoredFields | null> {
		const [row] = await database
			.select(fieldsColumns)
			.from(fileFields)
			.innerJoin(nodes, isCurrentFields)
			.where(and(eq(fileFields.nodeId, fileId), eq(fileFields.ownerId, ownerId)));

		return row === undefined ? null : toStoredFields(row);
	}
}

export function toStoredFields(row: FieldsRow): StoredFields {
	return { ...row, documentKind: documentKindSchema.parse(row.documentKind) };
}
