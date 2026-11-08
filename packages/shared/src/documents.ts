import { z } from 'zod';

import { literalsOf } from './literals';
import { pageQuerySchema } from './pagination';
import { locatedNodeSchema } from './views';

export type DocumentKind = z.infer<typeof documentKindSchema>;

export type FileFields = z.infer<typeof fileFieldsSchema>;

export type FileFieldsResponse = z.infer<typeof fileFieldsResponseSchema>;

export type DocumentSort = z.infer<typeof documentSortSchema>;

export type DocumentEntry = z.infer<typeof documentEntrySchema>;

export type DocumentPage = z.infer<typeof documentPageSchema>;

export type DocumentSummary = z.infer<typeof documentSummarySchema>;

export const MAX_COUNTERPARTY_LENGTH = 200;

// How far ahead "falls due soon" may look.
export const MAX_DUE_WINDOW_DAYS = 366;

// What a document is, as the model reads it.
// As a tuple too: the database's check is built from the same list.
export const DOCUMENT_KINDS = ['invoice', 'receipt', 'bill', 'contract', 'statement', 'other'] as const;

export const documentKindSchema = z.enum(DOCUMENT_KINDS);

// A calendar day, without a time or a zone: the date a document bears.
export const calendarDateSchema = z.iso.date();

// The fields read from a file's text, each null when the document does not say. The amount is in
// cents of its currency (an ISO 4217 code), so it sorts and filters exactly.
export const fileFieldsSchema = z.object({
	documentKind: documentKindSchema,
	amountCents: z.number().int().nonnegative().nullable(),
	currency: z
		.string()
		.regex(/^[A-Z]{3}$/)
		.nullable(),
	documentDate: calendarDateSchema.nullable(),
	dueDate: calendarDateSchema.nullable(),
	counterparty: z.string().max(MAX_COUNTERPARTY_LENGTH).nullable(),
	extractedAt: z.iso.datetime(),
});

// Null until they are read, and again once a new version makes them stale.
export const fileFieldsResponseSchema = z.object({ fields: fileFieldsSchema.nullable() });

// Newest first, by the document's own date or by its amount; or the due date nearest first.
export const documentSortSchema = z.enum(['date', 'amount', 'due']);

export const DOCUMENT_SORT = literalsOf(documentSortSchema.options);

// "Bills of October over 500": the kind, the month (YYYY-MM) of the document's date, a least amount.
export const documentQuerySchema = pageQuerySchema.extend({
	kind: documentKindSchema.optional(),
	month: z
		.string()
		.regex(/^\d{4}-(0[1-9]|1[0-2])$/)
		.optional(),
	minAmountCents: z.coerce.number().int().nonnegative().optional(),
	// Only what came from or went to this party, accents and case not counting.
	counterparty: z.string().trim().min(1).max(MAX_COUNTERPARTY_LENGTH).optional(),
	// Only what falls due from today to this many days ahead: "to pay in the next 30 days".
	dueWithinDays: z.coerce.number().int().min(1).max(MAX_DUE_WINDOW_DAYS).optional(),
	sort: documentSortSchema.default('date'),
});

// The same filters, for the summary of all the documents they keep (no page, no order).
export const documentSummaryQuerySchema = documentQuerySchema.omit({ cursor: true, limit: true, sort: true });

// A sum in one currency: documents in different currencies are never added together.
const amountInCurrencySchema = z.object({ currency: z.string(), amountCents: z.number().int().nonnegative() });

// How many documents the filters keep and what they add up to; and what was spent month by month
// (bills, invoices and receipts of the last twelve months), whatever the filters, for the chart.
export const documentSummarySchema = z.object({
	count: z.number().int().nonnegative(),
	totals: z.array(amountInCurrencySchema),
	spentByMonth: z.array(amountInCurrencySchema.extend({ month: z.string() })),
});

// The kinds that are money spent, for the spending by month: a contract or a statement is not.
export const SPENDING_KINDS = ['invoice', 'receipt', 'bill'] as const satisfies ReadonlyArray<DocumentKind>;

const documentEntrySchema = z.object({ item: locatedNodeSchema, fields: fileFieldsSchema });

export const documentPageSchema = z.object({ items: z.array(documentEntrySchema), nextCursor: z.string().nullable() });

export type DocumentsPending = z.infer<typeof documentsPendingSchema>;

export type DocumentBatch = z.infer<typeof documentBatchSchema>;

// The files that read like documents and have no fields read yet.
export const documentsPendingSchema = z.object({ count: z.number().int().nonnegative() });

// One batch read: how many got their fields, how many the model could not read, how many are left.
export const documentBatchSchema = z.object({
	read: z.number().int().nonnegative(),
	failed: z.number().int().nonnegative(),
	remaining: z.number().int().nonnegative(),
});
