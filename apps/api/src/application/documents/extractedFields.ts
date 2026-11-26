import { z } from 'zod';

import { calendarDateSchema, CENTS_PER_UNIT, DOCUMENT_KINDS, documentKindSchema, MAX_COUNTERPARTY_LENGTH, type DocumentKind } from '@archeion/shared';

import type { OutputSchema } from '../ai/assistantModel';

export type ExtractedFields = {
	readonly documentKind: DocumentKind;
	readonly amountCents: number | null;
	readonly currency: string | null;
	readonly documentDate: string | null;
	readonly dueDate: string | null;
	readonly counterparty: string | null;
};

// Far beyond any personal document, and well inside a safe integer once in cents.
const MAX_AMOUNT = 1e11;

const NULLABLE_NUMBER = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const NULLABLE_STRING = { anyOf: [{ type: 'string' }, { type: 'null' }] };
const NULLABLE_DATE = { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] };

/**
 * The shape the provider holds the answer to, key by key: only JSON of this form comes back. The
 * ranges (no negative amount, a three-letter currency) are not something it enforces, so the schema
 * below still checks every value.
 */
export const EXTRACTED_FIELDS_OUTPUT_SCHEMA: OutputSchema = {
	type: 'object',
	properties: {
		documentKind: { type: 'string', enum: [...DOCUMENT_KINDS] },
		amount: NULLABLE_NUMBER,
		currency: NULLABLE_STRING,
		documentDate: NULLABLE_DATE,
		dueDate: NULLABLE_DATE,
		counterparty: NULLABLE_STRING,
	},
	required: ['documentKind', 'amount', 'currency', 'documentDate', 'dueDate', 'counterparty'],
	additionalProperties: false,
};

// What the model is asked to answer. A field it gets wrong falls back to "not said", never to a guess.
const answerSchema = z.object({
	documentKind: documentKindSchema.catch('other'),
	amount: z.number().nonnegative().max(MAX_AMOUNT).nullable().catch(null),
	currency: z
		.string()
		.regex(/^[A-Z]{3}$/)
		.nullable()
		.catch(null),
	documentDate: calendarDateSchema.nullable().catch(null),
	dueDate: calendarDateSchema.nullable().catch(null),
	counterparty: z.string().trim().max(MAX_COUNTERPARTY_LENGTH).nullable().catch(null),
});

/**
 * The fields out of the model's answer: the JSON object in it, checked field by field. Null when
 * the answer holds no such object: the model's words are data, and only this shape gets through.
 */
export function parseExtractedFields(answer: string): ExtractedFields | null {
	const start = answer.indexOf('{');
	const end = answer.lastIndexOf('}');

	if (start === -1 || end < start) {
		return null;
	}

	const parsed = answerSchema.safeParse(parseJsonOrNull(answer.slice(start, end + 1)));

	if (!parsed.success) {
		return null;
	}

	const { amount, counterparty, ...rest } = parsed.data;

	return {
		...rest,
		amountCents: amount === null ? null : Math.round(amount * CENTS_PER_UNIT),
		counterparty: counterparty === null || counterparty === '' ? null : counterparty,
	};
}

function parseJsonOrNull(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		// Not JSON: the caller treats it as no answer.
		return null;
	}
}
