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

export const MAX_COUNTERPARTY_LENGTH = 200;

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

// Newest first, by the document's own date or by its amount.
export const documentSortSchema = z.enum(['date', 'amount']);

export const DOCUMENT_SORT = literalsOf(documentSortSchema.options);

// "Bills of October over 500": the kind, the month (YYYY-MM) of the document's date, a least amount.
export const documentQuerySchema = pageQuerySchema.extend({
	kind: documentKindSchema.optional(),
	month: z
		.string()
		.regex(/^\d{4}-(0[1-9]|1[0-2])$/)
		.optional(),
	minAmountCents: z.coerce.number().int().nonnegative().optional(),
	sort: documentSortSchema.default('date'),
});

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
