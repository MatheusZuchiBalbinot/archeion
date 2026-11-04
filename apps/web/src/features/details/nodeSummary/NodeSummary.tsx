import { Sparkles } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { summaryLanguageSchema, type SummaryLanguage } from '@archeion/shared';

import { summarizeNode } from '@/api/assistantApi';
import BusyButton from '@/components/ui/BusyButton';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import detailsStyles from '@/features/details/details.module.css';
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
 * On request only: each one is a paid call. Shown as text, never as HTML. Keyed by the item and its
 * content by the panel, so a new version starts over.
 */
export default function NodeSummary({ nodeId }: NodeSummaryProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const [state, setState] = useState<SummaryState>({ status: 'idle' });
	const parsedLanguage = summaryLanguageSchema.safeParse(i18n.resolvedLanguage ?? i18n.language);
	const language = parsedLanguage.success ? parsedLanguage.data : DEFAULT_LANGUAGE;

	async function summarize(): Promise<void> {
		setState({ status: 'loading' });

		const result = await summarizeNode(nodeId, language);

		setState(result.ok ? { status: 'ready', text: result.data.summary } : { status: 'failed', error: result.error });
	}

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.summary.title')}
			</h3>
			{state.status === 'ready' && <p className={detailsStyles.detailsSummary}>{state.text}</p>}
			{state.status === 'failed' && (
				<p role="alert" className={detailsStyles.detailsHint}>
					{t(failureKeyOf(state.error))}
				</p>
			)}
			<BusyButton
				className={cx('button button-secondary', detailsStyles.detailsSummaryButton)}
				isBusy={state.status === 'loading'}
				onClick={() => void summarize()}
			>
				<Sparkles size={ICON_SIZE} aria-hidden="true" />
				{state.status === 'ready' ? t('details.summary.again') : t('details.summary.start')}
			</BusyButton>
		</section>
	);
}

function failureKeyOf(error: ApiErrorCode): FailureKey {
	if (error === 'nothing_to_read') {
		return 'details.summary.nothing';
	}

	return aiFailureKeyOf(error) ?? 'details.summary.failed';
}
