import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { summaryLanguageSchema, type SummaryLanguage } from '@archeion/shared';

import { getKeptSummary, summarizeNode } from '@/api/assistantApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import BusyButton from '@/components/ui/BusyButton';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import detailsStyles from '@/features/details/details.module.css';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { cx } from '@/lib/cx';

import { aiFailureKeyOf, type AiFailureKey } from '../domain/aiFailure/aiFailure';

type NodeSummaryProps = {
	readonly nodeId: string;
};

type SummaryState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; text: string } | { status: 'failed'; error: ApiErrorCode };

type FailureKey = AiFailureKey | 'details.summary.nothing' | 'details.summary.failed';

const ICON_SIZE = 16;
const DEFAULT_LANGUAGE: SummaryLanguage = 'pt-BR';

/**
 * The summary kept for the content shows at once; a new one only on request, each a paid call, and
 * only when the server has a model. Shown as text, never as HTML. Keyed by the item and its content
 * by the panel, so a new version starts over.
 */
export default function NodeSummary({ nodeId }: NodeSummaryProps): ReactElement | null {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const [state, setState] = useState<SummaryState>({ status: 'idle' });
	const parsedLanguage = summaryLanguageSchema.safeParse(i18n.resolvedLanguage ?? i18n.language);
	const language = parsedLanguage.success ? parsedLanguage.data : DEFAULT_LANGUAGE;
	const queryClient = useQueryClient();
	const isAvailable = useIsAssistantAvailable();
	const kept = useQuery({ queryKey: QUERY_KEYS.keptSummary(nodeId, language), queryFn: () => getKeptSummary(nodeId, language) });
	const keptText = kept.data?.ok === true ? kept.data.data.summary : null;
	const shownText = state.status === 'ready' ? state.text : keptText;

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
			{state.status === 'failed' && (
				<p role="alert" className={detailsStyles.detailsHint}>
					{t(failureKeyOf(state.error))}
				</p>
			)}
			{isAvailable && (
				<BusyButton
					className={cx('button button-secondary', detailsStyles.detailsSummaryButton)}
					isBusy={state.status === 'loading'}
					onClick={() => void summarize()}
				>
					<Sparkles size={ICON_SIZE} aria-hidden="true" />
					{shownText === null ? t('details.summary.start') : t('details.summary.again')}
				</BusyButton>
			)}
		</section>
	);
}

function failureKeyOf(error: ApiErrorCode): FailureKey {
	if (error === 'nothing_to_read') {
		return 'details.summary.nothing';
	}

	return aiFailureKeyOf(error) ?? 'details.summary.failed';
}
