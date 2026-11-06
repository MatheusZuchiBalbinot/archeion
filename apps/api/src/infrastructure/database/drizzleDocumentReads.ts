import { and, desc, eq, gte, sql, type SQL } from 'drizzle-orm';

import { DOCUMENT_SORT, type DocumentSort } from '@archeion/shared';

import type { DocumentEntry, DocumentReads, DocumentViewQuery } from '../../application/documents/documentReads';
import { isVisible, reachableBy } from './access';
import type { Database } from './database';
import { fieldsColumns, isCurrentFields, toStoredFields, type FieldsRow } from './drizzleFileFieldsRepository';
import { locatedColumns, location, toLocatedEntry, type LocatedRow } from './locatedRows';
import { toNodeId } from './rowMapping';
import { fileFields, nodes } from './schema';

export function createDocumentReads(database: Database): DocumentReads {
	return { listDocuments };

	async function listDocuments(query: DocumentViewQuery): Promise<ReadonlyArray<DocumentEntry>> {
		const sortValue = documentSortValue(query.sort);
		const conditions = [
			reachableBy(query.ownerId),
			isVisible,
			query.kind === null ? undefined : eq(fileFields.documentKind, query.kind),
			query.month === null ? undefined : inMonth(query.month),
			query.minAmountCents === null ? undefined : gte(fileFields.amountCents, query.minAmountCents),
			query.after === null ? undefined : sql`(${sortValue}, ${nodes.id}) < (${query.after.value}, ${query.after.id}::uuid)`,
		];
		const rows = await database
			.select({ ...locatedColumns, ...fieldsColumns, sortValue })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(fileFields, isCurrentFields)
			.where(and(...conditions))
			.orderBy(desc(sortValue), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toDocumentEntry);
	}
}

// The sorted value as text that sorts as the value does: the ISO date, or the amount zero-padded.
// A document without it gets the lowest value, so it comes last.
function documentSortValue(sort: DocumentSort): SQL<string> {
	if (sort === DOCUMENT_SORT.date) {
		return sql<string>`coalesce(${fileFields.documentDate}::text, '')`;
	}

	return sql<string>`coalesce(lpad(${fileFields.amountCents}::text, 20, '0'), '')`;
}

function inMonth(month: string): SQL {
	const firstDay = `${month}-01`;

	return sql`${fileFields.documentDate} >= ${firstDay}::date and ${fileFields.documentDate} < ${firstDay}::date + interval '1 month'`;
}

function toDocumentEntry(row: LocatedRow & FieldsRow & { readonly sortValue: string }): DocumentEntry {
	return { ...toLocatedEntry(row, { value: row.sortValue, id: toNodeId(row.id) }), fields: toStoredFields(row) };
}
