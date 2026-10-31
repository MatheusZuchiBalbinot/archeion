import { Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useAssistant } from '@/components/assistant/assistantContext';
import MarkdownView from '@/components/preview/MarkdownView';
import type { ChatEntry } from '@/domain/assistantConversation';
import { parseMarkdown } from '@/domain/preview/markdown';

import ProposalCard from './ProposalCard';

type QuestionProps = {
	readonly content: string;
};

type AnswerProps = {
	readonly entry: Extract<ChatEntry, { role: 'assistant' }>;
};

const AVATAR_ICON_SIZE = 15;

/**
 * The conversation, oldest first, as a log: what is added is read out, the rest is not repeated.
 * It follows the newest message as it comes.
 */
export default function AssistantLog(): ReactElement {
	const { t } = useTranslation();
	const { entries, isWaiting } = useAssistant();
	const endRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		endRef.current?.scrollIntoView({ block: 'end' });
	}, [entries, isWaiting]);

	return (
		<div className="assistant-log">
			{/* The log is a wrapper: a list may not take the role, and its items must stay in the list. */}
			<div role="log">
				<ol className="assistant-entries">
					{entries.map((entry) =>
						entry.role === 'user' ? <Question key={entry.id} content={entry.content} /> : <Answer key={entry.id} entry={entry} />,
					)}
				</ol>
			</div>
			{isWaiting && (
				<p role="status" className="assistant-thinking">
					<span className="assistant-avatar" aria-hidden="true">
						<Sparkles size={AVATAR_ICON_SIZE} />
					</span>
					{t('assistant.thinking')}
					<span className="assistant-dots" aria-hidden="true" />
				</p>
			)}
			<div ref={endRef} />
		</div>
	);
}

function Question({ content }: QuestionProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className="assistant-question">
			<p className="visually-hidden">{t('assistant.you')}</p>
			<p className="assistant-bubble">{content}</p>
		</li>
	);
}

function Answer({ entry }: AnswerProps): ReactElement {
	const { t, i18n } = useTranslation();
	const blocks = useMemo(() => parseMarkdown(entry.content), [entry.content]);
	const toolNames = entry.toolCalls.map((name) => t(`assistant.tools.${name}`, { defaultValue: name }));
	const uniqueToolNames = [...new Set(toolNames)];
	const consulted = new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: 'conjunction' }).format(uniqueToolNames);
	const isEmpty = entry.content === '' && entry.proposals.length === 0;

	return (
		<li className="assistant-answer">
			<span className="assistant-avatar" aria-hidden="true">
				<Sparkles size={AVATAR_ICON_SIZE} />
			</span>
			<div className="assistant-answer-body">
				<p className="visually-hidden">{t('assistant.assistantName')}</p>
				{entry.content !== '' && (
					<div className="assistant-bubble">
						<MarkdownView blocks={blocks} />
					</div>
				)}
				{isEmpty && <p className="assistant-bubble assistant-muted">{t('assistant.emptyReply')}</p>}
				{uniqueToolNames.length > 0 && <p className="assistant-consulted">{t('assistant.consulted', { tools: consulted })}</p>}
				{entry.proposals.map((proposal) => (
					<ProposalCard key={proposal.id} entryId={entry.id} entry={proposal} />
				))}
			</div>
		</li>
	);
}
