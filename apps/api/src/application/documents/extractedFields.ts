import { z } from 'zod';

import { calendarDateSchema, documentKindSchema, MAX_COUNTERPARTY_LENGTH, type DocumentKind } from '@archeion/shared';

export type ExtractedFields = {
	readonly documentKind: DocumentKind;
	readonly amountCents: number | null;
	readonly currency: string | null;
	readonly documentDate: string | null;
	readonly dueDate: string | null;
	readonly counterparty: string | null;
};

const CENTS_PER_UNIT = 100;
// Far beyond any personal document, and well inside a safe integer once in cents.
const MAX_AMOUNT = 1e11;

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
