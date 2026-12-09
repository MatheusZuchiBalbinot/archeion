import { CircleAlert, MessageSquarePlus, PlugZap, Sparkles } from 'lucide-react';
import { useEffect, useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { API_ERROR_CODE, ICON_SIZE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { aiFailureKeyOf, type AiFailureKey } from '@/features/details/domain/aiFailure/aiFailure';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import AiAllowance from '../aiAllowance/AiAllowance';
import AssistantComposer from '../assistantComposer/AssistantComposer';
import { useAssistant } from '../assistantContext';
import AssistantLog from '../assistantLog/AssistantLog';
import styles from './AssistantPage.module.css';

const SUGGESTIONS = ['largest', 'today', 'copies', 'tidy'] as const;

// The failures a turn can end in that the page words itself; the rest share the app's.
const TURN_ERROR_KEYS: Partial<Record<ApiErrorCode, TurnErrorKey>> = {
	[API_ERROR_CODE.assistant_failed]: 'assistant.errors.failed',
	[API_ERROR_CODE.assistant_declined]: 'assistant.errors.declined',
	[API_ERROR_CODE.assistant_busy]: 'assistant.errors.busy',
	[API_ERROR_CODE.assistant_conversation_full]: 'assistant.errors.full',
};

type TurnErrorKey =
	'assistant.errors.failed' | 'assistant.errors.declined' | 'assistant.errors.busy' | 'assistant.errors.full';

// Asking again changes nothing for these: the server has no model, or the conversation is full.
const NOT_RETRIED: ReadonlySet<ApiErrorCode> = new Set([
	API_ERROR_CODE.assistant_unavailable,
	API_ERROR_CODE.assistant_conversation_full,
]);

/** The conversation is kept by the API: the page picks it up when it opens. */
export default function AssistantPage(): ReactElement {
	const { t } = useTranslation();
	const logTitleId = useId();
	const { entries, error, send, retry, startOver, restore } = useAssistant();
	const isAvailable = useIsAssistantAvailable();

	useDocumentTitle(t('assistant.title'));
	useEffect(() => {
		void restore();
	}, [restore]);

	if (!isAvailable) {
		return (
			<div className="page-narrow">
				<PageHeader
					eyebrow={t('nav.sections.tools')}
					title={t('assistant.title')}
					description={t('assistant.description')}
				/>
				<StateMessage icon={PlugZap} title={t('assistant.unavailable.title')} text={t('assistant.unavailable.text')} />
			</div>
		);
	}

	return (
		<div className="page-narrow">
			<PageHeader
				eyebrow={t('nav.sections.tools')}
				title={t('assistant.title')}
				description={t('assistant.description')}
				actions={
					<>
						<button
							type="button"
							className="button button-secondary"
							disabled={entries.length === 0}
							onClick={startOver}
						>
							<MessageSquarePlus size={ICON_SIZE.md} aria-hidden="true" />
							{t('assistant.startOver')}
						</button>
					</>
				}
			/>
			<section className={styles.assistant} aria-labelledby={logTitleId}>
				<h2 id={logTitleId} className="visually-hidden">
					{t('assistant.logTitle')}
				</h2>
				{entries.length === 0 ? (
					<div className={styles.assistantWelcome}>
						<span className={styles.assistantWelcomeIcon} aria-hidden="true">
							<Sparkles size={ICON_SIZE.xxl} />
						</span>
						<p className={styles.assistantWelcomeTitle}>{t('assistant.welcomeTitle')}</p>
						<p className={styles.assistantWelcomeText}>{t('assistant.welcomeText')}</p>
						<ul className={styles.assistantSuggestions} aria-label={t('assistant.suggestionsLabel')}>
							{SUGGESTIONS.map((key) => (
								<li key={key}>
									<button
										type="button"
										className={styles.assistantSuggestion}
										onClick={() => send(t(`assistant.suggestions.${key}`))}
									>
										{t(`assistant.suggestions.${key}`)}
									</button>
								</li>
							))}
						</ul>
					</div>
				) : (
					<AssistantLog />
				)}
				{error !== null && (
					<div role="alert" className={styles.assistantError}>
						<CircleAlert size={ICON_SIZE.md} aria-hidden="true" />
						<p>{t(errorKeyOf(error))}</p>
						{!NOT_RETRIED.has(error) && (
							<button type="button" className="button button-secondary" onClick={retry}>
								{t('assistant.retry')}
							</button>
						)}
					</div>
				)}
				<AssistantComposer />
				<p className={styles.assistantNote}>{t('assistant.note')}</p>
				<AiAllowance />
			</section>
		</div>
	);
}

function errorKeyOf(error: ApiErrorCode): AiFailureKey | TurnErrorKey | 'assistant.errors.generic' {
	return TURN_ERROR_KEYS[error] ?? aiFailureKeyOf(error) ?? 'assistant.errors.generic';
}
