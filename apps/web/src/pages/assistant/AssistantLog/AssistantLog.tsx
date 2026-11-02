import { Sparkles } from 'lucide-react';
import { useEffect, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useAssistant } from '@/components/assistant/assistantContext/assistantContext';
import MarkdownView from '@/components/preview/MarkdownView/MarkdownView';
import type { ChatEntry } from '@/domain/assistant/assistantConversation';
import { cx } from '@/lib/cx';

import ProposalCard from '../ProposalCard/ProposalCard';
import styles from './AssistantLog.module.css';

type QuestionProps = {
	readonly content: string;
};

type AnswerProps = {
	readonly entry: Extract<ChatEntry, { role: 'assistant' }>;
};

const AVATAR_ICON_SIZE = 15;

/**
 * A log: what is added is read out, the rest is not repeated.
 */
export default function AssistantLog(): ReactElement {
	const { t } = useTranslation();
	const { entries, isWaiting } = useAssistant();
	const endRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		endRef.current?.scrollIntoView({ block: 'end' });
	}, [entries, isWaiting]);

	return (
		<div className={styles.assistantLog}>
			{/* The log is a wrapper: a list may not take the role, and its items must stay in the list. */}
			<div role="log">
				<ol className={styles.assistantEntries}>
					{entries.map((entry) =>
						entry.role === 'user' ? <Question key={entry.id} content={entry.content} /> : <Answer key={entry.id} entry={entry} />,
					)}
				</ol>
			</div>
			{isWaiting && (
				<p role="status" className={styles.assistantThinking}>
					<span className={styles.assistantAvatar} aria-hidden="true">
						<Sparkles size={AVATAR_ICON_SIZE} />
					</span>
					{t('assistant.thinking')}
					<span className={styles.assistantDots} aria-hidden="true" />
				</p>
			)}
			<div ref={endRef} />
		</div>
	);
}

function Question({ content }: QuestionProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className={styles.assistantQuestion}>
			<p className="visually-hidden">{t('assistant.you')}</p>
			<p className={styles.assistantBubble}>{content}</p>
		</li>
	);
}

function Answer({ entry }: AnswerProps): ReactElement {
	const { t, i18n } = useTranslation();
	const toolNames = entry.toolCalls.map((name) => t(`assistant.tools.${name}`, { defaultValue: name }));
	const uniqueToolNames = [...new Set(toolNames)];
	const consulted = new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: 'conjunction' }).format(uniqueToolNames);
	const isEmpty = entry.content === '' && entry.proposals.length === 0;

	return (
		<li className={styles.assistantAnswer}>
			<span className={styles.assistantAvatar} aria-hidden="true">
				<Sparkles size={AVATAR_ICON_SIZE} />
			</span>
			<div className={styles.assistantAnswerBody}>
				<p className="visually-hidden">{t('assistant.assistantName')}</p>
				{entry.content !== '' && (
					<div className={styles.assistantBubble}>
						<MarkdownView text={entry.content} />
					</div>
				)}
				{isEmpty && <p className={cx(styles.assistantBubble, styles.assistantMuted)}>{t('assistant.emptyReply')}</p>}
				{uniqueToolNames.length > 0 && <p className={styles.assistantConsulted}>{t('assistant.consulted', { tools: consulted })}</p>}
				{entry.proposals.map((proposal) => (
					<ProposalCard key={proposal.id} entryId={entry.id} entry={proposal} />
				))}
			</div>
		</li>
	);
}
