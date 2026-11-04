import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScanText } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileFields } from '@archeion/shared';

import { extractFileFields, getFileFields } from '@/api/documentsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import BusyButton from '@/components/ui/BusyButton';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { cx } from '@/lib/cx';

import { aiFailureKeyOf, type AiFailureKey } from './domain/aiFailure/aiFailure';
import { formatAmount, formatCalendarDate } from './domain/documentFields/documentFields';
import detailsStyles from './details.module.css';

type DocumentFieldsProps = {
	readonly fileId: string;
};

type FieldsListProps = {
	readonly fields: FileFields;
};

type FailureKey = AiFailureKey | 'details.summary.nothing' | 'documents.fields.failed';

const ICON_SIZE = 16;

/**
 * What was read from a document. Reading it again is a paid call, offered only when the server has a
 * model; without one, a file never read shows nothing.
 */
export default function DocumentFields({ fileId }: DocumentFieldsProps): ReactElement | null {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const headingId = useId();
	const [isReading, setIsReading] = useState(false);
	const [failure, setFailure] = useState<ApiErrorCode | null>(null);
	const query = useQuery({ queryKey: QUERY_KEYS.fileFields(fileId), queryFn: () => getFileFields(fileId) });
	const fields = query.data?.ok === true ? query.data.data.fields : null;
	const isAvailable = useIsAssistantAvailable();

	async function read(): Promise<void> {
		setIsReading(true);
		setFailure(null);

		const result = await extractFileFields(fileId);

		setIsReading(false);

		if (!result.ok) {
			// Counted on the day's allowance even when it failed.
			void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage });
			setFailure(result.error);

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	if (!isAvailable && fields === null) {
		return null;
	}

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('documents.fields.title')}
			</h3>
			{fields !== null && <FieldsList fields={fields} />}
			{fields === null && failure === null && <p className={detailsStyles.detailsHint}>{t('documents.fields.none')}</p>}
			{failure !== null && (
				<p role="alert" className={detailsStyles.detailsHint}>
					{t(failureKeyOf(failure))}
				</p>
			)}
			{isAvailable && (
				<BusyButton className={cx('button button-secondary', detailsStyles.detailsSummaryButton)} isBusy={isReading} onClick={() => void read()}>
					<ScanText size={ICON_SIZE} aria-hidden="true" />
					{fields === null ? t('documents.fields.read') : t('documents.fields.readAgain')}
				</BusyButton>
			)}
		</section>
	);
}

function FieldsList({ fields }: FieldsListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;

	return (
		<dl className={detailsStyles.detailsList}>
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

	return aiFailureKeyOf(error) ?? 'documents.fields.failed';
}
