import { Sparkles } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { summaryLanguageSchema, type SummaryLanguage } from '@archeion/shared';

import { summarizeNode } from '@/api/assistantApi';
import type { ApiErrorCode } from '@/api/client';
import BusyButton from '@/components/ui/BusyButton';

type NodeSummaryProps = {
	readonly nodeId: string;
};

type SummaryState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; text: string } | { status: 'failed'; error: ApiErrorCode };

type FailureKey = 'details.summary.nothing' | 'assistant.errors.unavailable' | 'assistant.errors.rateLimited' | 'details.summary.failed';

const ICON_SIZE = 16;
const DEFAULT_LANGUAGE: SummaryLanguage = 'pt-BR';

/**
 * What an item is about, in a few lines written by the model, on request only (each one is a paid
 * call). The text is shown as text, line by line, never as HTML. Keyed by the item and its content
 * by the panel, so a new version starts over.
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
		<section className="details-sharing" aria-labelledby={headingId}>
			<h3 id={headingId} className="details-subtitle">
				{t('details.summary.title')}
			</h3>
			{state.status === 'ready' && <p className="details-summary">{state.text}</p>}
			{state.status === 'failed' && (
				<p role="alert" className="details-hint">
					{t(failureKeyOf(state.error))}
				</p>
			)}
			<BusyButton className="button button-secondary details-summary-button" isBusy={state.status === 'loading'} onClick={() => void summarize()}>
				<Sparkles size={ICON_SIZE} aria-hidden="true" />
				{state.status === 'ready' ? t('details.summary.again') : t('details.summary.start')}
			</BusyButton>
		</section>
	);
}

function failureKeyOf(error: ApiErrorCode): FailureKey {
	if (error === 'nothing_to_summarize') {
		return 'details.summary.nothing';
	}

	if (error === 'assistant_unavailable') {
		return 'assistant.errors.unavailable';
	}

	return error === 'rate_limited' ? 'assistant.errors.rateLimited' : 'details.summary.failed';
}
