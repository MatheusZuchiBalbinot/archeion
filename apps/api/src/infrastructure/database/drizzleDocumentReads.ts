import { and, asc, desc, eq, gte, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';

import { DOCUMENT_SORT, SPENDING_KINDS, type DocumentSort, type UserId } from '@archeion/shared';

import type {
	DocumentEntry,
	DocumentFilterQuery,
	DocumentReads,
	DocumentTotals,
	DocumentViewQuery,
	MonthSpending,
} from '../../application/documents/documentReads';
import { isVisible, reachableBy } from './access';
import type { Database } from './database';
import { fieldsColumns, isCurrentFields, toStoredFields, type FieldsRow } from './drizzleFileFieldsRepository';
import { locatedColumns, location, toLocatedEntry, type LocatedRow } from './locatedRows';
import { toNodeId } from './rowMapping';
import { fileFields, nodes } from './schema';

// The latest date a due date's inverse is counted from: the nearest due date sorts first in the
// same descending order as the other sorts.
const LAST_DATE_NUMBER = 99_991_231;
const SORT_TEXT_WIDTH = 20;

export function createDocumentReads(database: Database): DocumentReads {
	return { listDocuments, totalDocuments, spendingByMonth };

	async function listDocuments(query: DocumentViewQuery): Promise<ReadonlyArray<DocumentEntry>> {
		const sortValue = documentSortValue(query.sort);
		const isAfterCursor =
			query.after === null
				? undefined
				: sql`(${sortValue}, ${nodes.id}) < (${query.after.value}, ${query.after.id}::uuid)`;
		const rows = await database
			.select({ ...locatedColumns, ...fieldsColumns, sortValue })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(fileFields, isCurrentFields)
			.where(and(...filterConditions(query), isAfterCursor))
			.orderBy(desc(sortValue), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toDocumentEntry);
	}

	// One row per currency (null for the documents without an amount), counted and summed together.
	async function totalDocuments(query: DocumentFilterQuery): Promise<DocumentTotals> {
		const rows = await database
			.select({
				currency: fileFields.currency,
				count: sql<number>`count(*)::int`,
				amountCents: sql<string | null>`sum(${fileFields.amountCents})::text`,
			})
			.from(nodes)
			.innerJoin(fileFields, isCurrentFields)
			.where(and(...filterConditions(query)))
			.groupBy(fileFields.currency);
		const totals = rows.flatMap((row) =>
			row.currency === null || row.amountCents === null
				? []
				: [{ currency: row.currency, amountCents: Number(row.amountCents) }],
		);

		return { count: rows.reduce((total, row) => total + row.count, 0), totals };
	}

	async function spendingByMonth(ownerId: UserId, since: string): Promise<ReadonlyArray<MonthSpending>> {
		const month = sql<string>`to_char(${fileFields.documentDate}, 'YYYY-MM')`;
		const rows = await database
			.select({ month, currency: fileFields.currency, amountCents: sql<string>`sum(${fileFields.amountCents})::text` })
			.from(nodes)
			.innerJoin(fileFields, isCurrentFields)
			.where(
				and(
					reachableBy(ownerId),
					isVisible,
					inArray(fileFields.documentKind, [...SPENDING_KINDS]),
					gte(fileFields.documentDate, since),
					isNotNull(fileFields.amountCents),
					isNotNull(fileFields.currency),
				),
			)
			.groupBy(month, fileFields.currency)
			.orderBy(asc(month));

		return rows.flatMap((row) =>
			row.currency === null ? [] : [{ month: row.month, currency: row.currency, amountCents: Number(row.amountCents) }],
		);
	}
}

function filterConditions(query: DocumentFilterQuery): ReadonlyArray<SQL | undefined> {
	return [
		reachableBy(query.ownerId),
		isVisible,
		query.kind === null ? undefined : eq(fileFields.documentKind, query.kind),
		query.month === null ? undefined : inMonth(query.month),
		query.minAmountCents === null ? undefined : gte(fileFields.amountCents, query.minAmountCents),
		query.counterparty === null
			? undefined
			: sql`archeion_unaccent(lower(${fileFields.counterparty})) = archeion_unaccent(lower(${query.counterparty}))`,
		query.dueBetween === null
			? undefined
			: sql`${fileFields.dueDate} between ${query.dueBetween.from}::date and ${query.dueBetween.to}::date`,
	];
}

// The sorted value as text that sorts as the value does: the ISO date, the amount zero-padded, or
// the due date inverted (nearest first). A document without it gets the lowest value, so it comes last.
function documentSortValue(sort: DocumentSort): SQL<string> {
	if (sort === DOCUMENT_SORT.date) {
		return sql<string>`coalesce(${fileFields.documentDate}::text, '')`;
	}

	if (sort === DOCUMENT_SORT.due) {
		return sql<string>`coalesce(lpad((${LAST_DATE_NUMBER} - to_char(${fileFields.dueDate}, 'YYYYMMDD')::int)::text, ${SORT_TEXT_WIDTH}, '0'), '')`;
	}

	return sql<string>`coalesce(lpad(${fileFields.amountCents}::text, ${SORT_TEXT_WIDTH}, '0'), '')`;
}

function inMonth(month: string): SQL {
	const firstDay = `${month}-01`;

	return sql`${fileFields.documentDate} >= ${firstDay}::date and ${fileFields.documentDate} < ${firstDay}::date + interval '1 month'`;
}

function toDocumentEntry(row: LocatedRow & FieldsRow & { readonly sortValue: string }): DocumentEntry {
	return { ...toLocatedEntry(row, { value: row.sortValue, id: toNodeId(row.id) }), fields: toStoredFields(row) };
}
