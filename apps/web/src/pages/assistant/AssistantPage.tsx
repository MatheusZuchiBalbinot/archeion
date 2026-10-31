import { CircleAlert, MessageSquarePlus, Sparkles } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { ApiErrorCode } from '@/api/client';
import { useAssistant } from '@/components/assistant/assistantContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import AssistantComposer from './components/AssistantComposer';
import AssistantLog from './components/AssistantLog';

const SUGGESTIONS = ['largest', 'today', 'copies', 'tidy'] as const;
const ICON_SIZE = 16;
const WELCOME_ICON_SIZE = 22;

/**
 * A conversation with the assistant: it reads the person's drive and prepares changes as cards
 * they confirm. Nothing is saved; the conversation lasts as long as the tab and the session.
 */
export default function AssistantPage(): ReactElement {
	const { t } = useTranslation();
	const logTitleId = useId();
	const { entries, error, send, retry, startOver } = useAssistant();

	useDocumentTitle(t('assistant.title'));

	return (
		<div className="page-narrow">
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.tools')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('assistant.title')}
					</h1>
					<p className="page-desc">{t('assistant.description')}</p>
				</div>
				<div className="page-actions">
					<button type="button" className="button button-secondary" disabled={entries.length === 0} onClick={startOver}>
						<MessageSquarePlus size={ICON_SIZE} aria-hidden="true" />
						{t('assistant.startOver')}
					</button>
				</div>
			</div>
			<section className="assistant" aria-labelledby={logTitleId}>
				<h2 id={logTitleId} className="visually-hidden">
					{t('assistant.logTitle')}
				</h2>
				{entries.length === 0 ? (
					<div className="assistant-welcome">
						<span className="assistant-welcome-icon" aria-hidden="true">
							<Sparkles size={WELCOME_ICON_SIZE} />
						</span>
						<p className="assistant-welcome-title">{t('assistant.welcomeTitle')}</p>
						<p className="assistant-welcome-text">{t('assistant.welcomeText')}</p>
						<ul className="assistant-suggestions" aria-label={t('assistant.suggestionsLabel')}>
							{SUGGESTIONS.map((key) => (
								<li key={key}>
									<button type="button" className="assistant-suggestion" onClick={() => send(t(`assistant.suggestions.${key}`))}>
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
					<div role="alert" className="assistant-error">
						<CircleAlert size={ICON_SIZE} aria-hidden="true" />
						<p>{t(errorKeyOf(error))}</p>
						{error !== 'assistant_unavailable' && (
							<button type="button" className="button button-secondary" onClick={retry}>
								{t('assistant.retry')}
							</button>
						)}
					</div>
				)}
				<AssistantComposer />
				<p className="assistant-note">{t('assistant.note')}</p>
			</section>
		</div>
	);
}

function errorKeyOf(
	error: ApiErrorCode,
): 'assistant.errors.unavailable' | 'assistant.errors.failed' | 'assistant.errors.rateLimited' | 'assistant.errors.generic' {
	if (error === 'assistant_unavailable') {
		return 'assistant.errors.unavailable';
	}

	if (error === 'assistant_failed') {
		return 'assistant.errors.failed';
	}

	return error === 'rate_limited' ? 'assistant.errors.rateLimited' : 'assistant.errors.generic';
}
