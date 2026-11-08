import type { Clock } from '../shared/clock';
import type { DocumentReads, DocumentTotals, MonthSpending } from './documentReads';
import { isoDateOf } from './dueWindow';
import { filterQueryOf, type DocumentFilterInput } from './listDocuments';

export type DocumentSummaryResult = DocumentTotals & {
	readonly spentByMonth: ReadonlyArray<MonthSpending>;
};

export type SummarizeDocuments = (input: DocumentFilterInput) => Promise<DocumentSummaryResult>;

export type SummarizeDocumentsDependencies = {
	readonly views: DocumentReads;
	readonly clock: Clock;
};

// The chart's months: this one and the eleven before it.
const SPENDING_MONTHS = 12;

/**
 * What the documents under the filters add up to, beside the spending of the last twelve months
 * (which the filters do not narrow: it is the chart that picks a month).
 */
export function buildSummarizeDocuments({ views, clock }: SummarizeDocumentsDependencies): SummarizeDocuments {
	return async function summarizeDocuments(input: DocumentFilterInput): Promise<DocumentSummaryResult> {
		const now = clock();
		const [totals, spentByMonth] = await Promise.all([
			views.totalDocuments(filterQueryOf(input, now)),
			views.spendingByMonth(input.ownerId, firstDayOfSpending(now)),
		]);

		return { ...totals, spentByMonth };
	};
}

function firstDayOfSpending(now: Date): string {
	return isoDateOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (SPENDING_MONTHS - 1), 1)));
}
