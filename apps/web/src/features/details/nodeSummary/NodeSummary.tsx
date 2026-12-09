import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { summaryLanguageSchema, type NodeId } from '@archeion/shared';

import { keptSummaryQuery, summarizeNode } from '@/api/assistantApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, DEFAULT_LANGUAGE, ICON_SIZE, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import detailsStyles from '@/features/details/details.module.css';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { cx } from '@/lib/cx';
import { localeOf } from '@/lib/locale';

import { aiFailureKeyOf, type AiFailureKey } from '../domain/aiFailure/aiFailure';

type NodeSummaryProps = {
	readonly nodeId: NodeId;
};

type SummaryState =
	| { status: 'idle' }
	| { status: 'loading' }
	| { status: 'ready'; text: string }
	| { status: 'failed'; error: ApiErrorCode };

type FailureKey = AiFailureKey | 'details.summary.nothing' | 'details.summary.failed';

/**
 * The summary kept for the content shows at once; a new one only on request, each a paid call, and only when the server
 * has a model. Shown as text, never as HTML. The panel keys it by the item and its content, so a new version starts
 * over.
 */
export default function NodeSummary({ nodeId }: NodeSummaryProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const [state, setState] = useState<SummaryState>({ status: 'idle' });
	const parsedLanguage = summaryLanguageSchema.safeParse(localeOf(i18n));
	const language = parsedLanguage.success ? parsedLanguage.data : DEFAULT_LANGUAGE;
	const queryClient = useQueryClient();
	const isAvailable = useIsAssistantAvailable();
	const kept = useQuery(keptSummaryQuery(nodeId, language));
	const keptText = kept.data?.ok === true ? kept.data.data.summary : null;
	const shownText = state.status === STATUS.ready ? state.text : keptText;

	async function summarize(): Promise<void> {
		setState({ status: 'loading' });

		const result = await summarizeNode(nodeId, language);

		// Counted on the day's allowance even when it failed.
		void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage });
		setState(result.ok ? { status: 'ready', text: result.data.summary } : { status: 'failed', error: result.error });
	}

	if (!isAvailable && shownText === null) {
		return null;
	}

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.summary.title')}
			</h3>
			{shownText !== null && <p className={detailsStyles.detailsSummary}>{shownText}</p>}
			{state.status === STATUS.failed && (
				<p role="alert" className={detailsStyles.detailsHint}>
					{t(failureKeyOf(state.error))}
				</p>
			)}
			{isAvailable && (
				<BusyButton
					className={cx('button button-secondary', detailsStyles.detailsSummaryButton)}
					isBusy={state.status === STATUS.loading}
					onClick={() => void summarize()}
				>
					<Sparkles size={ICON_SIZE.md} aria-hidden="true" />
					{shownText === null ? t('details.summary.start') : t('details.summary.again')}
				</BusyButton>
			)}
		</section>
	);
}

function failureKeyOf(error: ApiErrorCode): FailureKey {
	if (error === API_ERROR_CODE.nothing_to_read) {
		return 'details.summary.nothing';
	}

	return aiFailureKeyOf(error) ?? 'details.summary.failed';
}
