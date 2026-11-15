import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MIME_TYPE, type DocumentEntry } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { listDocuments } from '@/api/drive/documentsApi';
import { useToast } from '@/components/toast/toastContext';
import type { DocumentFilters } from '@/domain/documents/documentFilters';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

import { documentsCsv, type CsvHeaders } from './documentsCsv/documentsCsv';

export type ExportDocuments = {
	readonly isExporting: boolean;
	readonly start: () => Promise<void>;
};

type Collected = { readonly ok: true; readonly entries: ReadonlyArray<DocumentEntry> } | { readonly ok: false; readonly error: ApiErrorCode };

/**
 * Every document under the page's filters, every page of them, saved as a CSV file: what goes into
 * a spreadsheet or the yearly tax return. Built in the browser from what the API lists; no file's
 * bytes are involved.
 */
export function useExportDocuments(filters: DocumentFilters): ExportDocuments {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const [isExporting, setIsExporting] = useState(false);

	async function start(): Promise<void> {
		setIsExporting(true);

		const collected = await collectAll(filters);

		setIsExporting(false);

		if (!collected.ok) {
			showToast({ tone: 'error', message: describeApiError(collected.error, t) });

			return;
		}

		const headers: CsvHeaders = {
			name: t('documents.columns.name'),
			kind: t('documents.columns.kind'),
			date: t('documents.columns.date'),
			due: t('documents.columns.due'),
			amount: t('documents.columns.amount'),
			currency: t('documents.columns.currency'),
			counterparty: t('documents.columns.counterparty'),
			location: t('documents.columns.location'),
		};
		const csv = documentsCsv(collected.entries, headers, (kind) => t(`documents.kinds.${kind}`));

		save(csv, `${t('documents.exportFileName')}.csv`);
	}

	return { isExporting, start };
}

async function collectAll(filters: DocumentFilters): Promise<Collected> {
	const entries: Array<DocumentEntry> = [];
	let cursor: string | null = null;

	do {
		const page = await listDocuments(filters, cursor);

		if (!page.ok) {
			return { ok: false, error: page.error };
		}

		entries.push(...page.data.items);
		cursor = page.data.nextCursor;
	} while (cursor !== null);

	return { ok: true, entries };
}

function save(csv: string, fileName: string): void {
	const address = URL.createObjectURL(new Blob([csv], { type: MIME_TYPE.csv }));
	const link = document.createElement('a');

	link.href = address;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(address);
}
