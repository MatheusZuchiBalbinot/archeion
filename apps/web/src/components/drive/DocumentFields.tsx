import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScanText } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileFields } from '@archeion/shared';

import type { ApiErrorCode } from '@/api/client';
import { extractFileFields, getFileFields } from '@/api/documentsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import BusyButton from '@/components/ui/BusyButton';
import { formatAmount, formatCalendarDate } from '@/domain/documentFields';

type DocumentFieldsProps = {
	readonly fileId: string;
};

type FieldsListProps = {
	readonly fields: FileFields;
};

type FailureKey = 'details.summary.nothing' | 'assistant.errors.unavailable' | 'assistant.errors.rateLimited' | 'documents.fields.failed';

const ICON_SIZE = 16;

/**
 * What a document says (its kind, amount, dates, the other party), read by the model on request
 * and kept with the file's content, so the documents page can filter and sort by it.
 */
export default function DocumentFields({ fileId }: DocumentFieldsProps): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const headingId = useId();
	const [isReading, setIsReading] = useState(false);
	const [failure, setFailure] = useState<ApiErrorCode | null>(null);
	const query = useQuery({ queryKey: QUERY_KEYS.fileFields(fileId), queryFn: () => getFileFields(fileId) });
	const fields = query.data?.ok === true ? query.data.data.fields : null;

	async function read(): Promise<void> {
		setIsReading(true);
		setFailure(null);

		const result = await extractFileFields(fileId);

		setIsReading(false);

		if (!result.ok) {
			setFailure(result.error);

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	return (
		<section className="details-sharing" aria-labelledby={headingId}>
			<h3 id={headingId} className="details-subtitle">
				{t('documents.fields.title')}
			</h3>
			{fields !== null && <FieldsList fields={fields} />}
			{fields === null && failure === null && <p className="details-hint">{t('documents.fields.none')}</p>}
			{failure !== null && (
				<p role="alert" className="details-hint">
					{t(failureKeyOf(failure))}
				</p>
			)}
			<BusyButton className="button button-secondary details-summary-button" isBusy={isReading} onClick={() => void read()}>
				<ScanText size={ICON_SIZE} aria-hidden="true" />
				{fields === null ? t('documents.fields.read') : t('documents.fields.readAgain')}
			</BusyButton>
		</section>
	);
}

function FieldsList({ fields }: FieldsListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;

	return (
		<dl className="details-list">
			<dt>{t('documents.columns.kind')}</dt>
			<dd>{t(`documents.kinds.${fields.documentKind}`)}</dd>
			{fields.amountCents !== null && (
				<>
					<dt>{t('documents.columns.amount')}</dt>
					<dd>{formatAmount(fields.amountCents, fields.currency, locale)}</dd>
				</>
			)}
			{fields.documentDate !== null && (
				<>
					<dt>{t('documents.columns.date')}</dt>
					<dd>{formatCalendarDate(fields.documentDate, locale)}</dd>
				</>
			)}
			{fields.dueDate !== null && (
				<>
					<dt>{t('documents.columns.due')}</dt>
					<dd>{formatCalendarDate(fields.dueDate, locale)}</dd>
				</>
			)}
			{fields.counterparty !== null && (
				<>
					<dt>{t('documents.columns.counterparty')}</dt>
					<dd>{fields.counterparty}</dd>
				</>
			)}
		</dl>
	);
}

function failureKeyOf(error: ApiErrorCode): FailureKey {
	if (error === 'nothing_to_read') {
		return 'details.summary.nothing';
	}

	if (error === 'assistant_unavailable') {
		return 'assistant.errors.unavailable';
	}

	return error === 'rate_limited' ? 'assistant.errors.rateLimited' : 'documents.fields.failed';
}
