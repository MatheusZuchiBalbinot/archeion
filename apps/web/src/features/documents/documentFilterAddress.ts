import { DOCUMENT_SORT, documentKindSchema, documentSortSchema, MAX_COUNTERPARTY_LENGTH } from '@archeion/shared';

import {
	DOCUMENT_COUNTERPARTY_PARAM,
	DOCUMENT_DUE_SOON_PARAM,
	DOCUMENT_DUE_SOON_VALUE,
	DOCUMENT_KIND_PARAM,
	DOCUMENT_MIN_AMOUNT_PARAM,
	DOCUMENT_MONTH_PARAM,
	DOCUMENT_SORT_PARAM,
} from '@/constants/archeion';
import type { AddressValues } from '@/hooks/useAddressMirror';

import type { DocumentFilterInput } from './documentFilterBar/DocumentFilterBar';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const AMOUNT = /^\d+([.,]\d{0,2})?$/;

/**
 * The documents' filters as the address keeps them. The address is the person's to edit: a value
 * that is not a known kind, month or amount means no filter.
 */
export function documentFilterInputOf(params: URLSearchParams): DocumentFilterInput {
	const kind = documentKindSchema.safeParse(params.get(DOCUMENT_KIND_PARAM));
	const sort = documentSortSchema.safeParse(params.get(DOCUMENT_SORT_PARAM));
	const month = params.get(DOCUMENT_MONTH_PARAM) ?? '';
	const minAmount = params.get(DOCUMENT_MIN_AMOUNT_PARAM) ?? '';
	const counterparty = params.get(DOCUMENT_COUNTERPARTY_PARAM)?.trim() ?? '';
	const hasCounterparty = counterparty !== '' && counterparty.length <= MAX_COUNTERPARTY_LENGTH;

	return {
		kind: kind.success ? kind.data : null,
		sort: sort.success ? sort.data : DOCUMENT_SORT.date,
		month: MONTH.test(month) ? month : '',
		minAmount: AMOUNT.test(minAmount) ? minAmount : '',
		counterparty: hasCounterparty ? counterparty : null,
		isDueSoon: params.get(DOCUMENT_DUE_SOON_PARAM) === DOCUMENT_DUE_SOON_VALUE,
	};
}

// The default order stays out of the address, so an unfiltered page has a plain one.
export function documentFilterAddressOf(input: DocumentFilterInput, settledAmount: string): AddressValues {
	return {
		[DOCUMENT_KIND_PARAM]: input.kind,
		[DOCUMENT_MONTH_PARAM]: input.month,
		[DOCUMENT_MIN_AMOUNT_PARAM]: settledAmount,
		[DOCUMENT_SORT_PARAM]: input.sort === DOCUMENT_SORT.date ? null : input.sort,
		[DOCUMENT_COUNTERPARTY_PARAM]: input.counterparty,
		[DOCUMENT_DUE_SOON_PARAM]: input.isDueSoon ? DOCUMENT_DUE_SOON_VALUE : null,
	};
}
