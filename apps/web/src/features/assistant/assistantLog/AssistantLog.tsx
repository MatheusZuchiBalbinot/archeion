import { Sparkles } from 'lucide-react';
import { useEffect, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { CHAT_ROLE } from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';
import MarkdownView from '@/features/preview/readers/markdownView/MarkdownView';
import { cx } from '@/lib/cx';
import { localeOf } from '@/lib/format/locale';
import markdownStyles from '@/styles/modules/markdown.module.css';

import { useAssistant, type LiveTurn } from '../assistantContext';
import type { ChatEntry } from '../assistantConversation/assistantConversation';
import ProposalCard from '../proposalCard/ProposalCard';
import styles from './AssistantLog.module.css';

type QuestionProps = {
	readonly content: string;
};

type AnswerProps = {
	readonly entry: Extract<ChatEntry, { role: 'assistant' }>;
};

type LiveAnswerProps = {
	readonly live: LiveTurn;
};

/** What is added is read out, the rest is not repeated. */
export default function AssistantLog(): ReactElement {
	const { t } = useTranslation();
	const { entries, isWaiting, live } = useAssistant();
	const endRef = useRef<HTMLDivElement>(null);
	const toolName = live.tool === null ? null : t(`assistant.tools.${live.tool}`, { defaultValue: live.tool });

	useEffect(() => {
		endRef.current?.scrollIntoView({ block: 'end' });
	}, [entries, isWaiting, live]);

	return (
		<div className={styles.assistantLog}>
			{/* The log is a wrapper: a list may not take the role, and its items must stay in the list. */}
			<div role="log">
				<ol className={styles.assistantEntries}>
					{entries.map((entry) =>
						entry.role === CHAT_ROLE.user ? (
							<Question key={entry.id} content={entry.content} />
						) : (
							<Answer key={entry.id} entry={entry} />
						),
					)}
				</ol>
			</div>
			{isWaiting && live.text !== '' && <LiveAnswer live={live} />}
			{isWaiting && (
				<p role="status" className={styles.assistantThinking}>
					<span className={styles.assistantAvatar} aria-hidden="true">
						<Sparkles size={ICON_SIZE.smPlus} />
					</span>
					{toolName === null ? t('assistant.thinking') : t('assistant.working', { tool: toolName })}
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
		<li className={markdownStyles.assistantQuestion}>
			<p className="visually-hidden">{t('assistant.you')}</p>
			<p className={markdownStyles.assistantBubble}>{content}</p>
		</li>
	);
}

// The answer as it is written. Out of the log and hidden from screen readers: read piece by piece it
// would be noise, and the whole answer is read out once it lands in the log.
function LiveAnswer({ live }: LiveAnswerProps): ReactElement {
	return (
		<div className={styles.assistantAnswer} aria-hidden="true">
			<span className={styles.assistantAvatar}>
				<Sparkles size={ICON_SIZE.smPlus} />
			</span>
			<div className={styles.assistantAnswerBody}>
				<div className={markdownStyles.assistantBubble}>
					<MarkdownView text={live.text} />
				</div>
			</div>
		</div>
	);
}

function Answer({ entry }: AnswerProps): ReactElement {
	const { t, i18n } = useTranslation();
	const toolNames = entry.toolCalls.map((name) => t(`assistant.tools.${name}`, { defaultValue: name }));
	const uniqueToolNames = [...new Set(toolNames)];
	const consulted = new Intl.ListFormat(localeOf(i18n), { type: 'conjunction' }).format(uniqueToolNames);
	const isEmpty = entry.content === '' && entry.proposals.length === 0;

	return (
		<li className={styles.assistantAnswer}>
			<span className={styles.assistantAvatar} aria-hidden="true">
				<Sparkles size={ICON_SIZE.smPlus} />
			</span>
			<div className={styles.assistantAnswerBody}>
				<p className="visually-hidden">{t('assistant.assistantName')}</p>
				{entry.content !== '' && (
					<div className={markdownStyles.assistantBubble}>
						<MarkdownView text={entry.content} />
					</div>
				)}
				{isEmpty && (
					<p className={cx(markdownStyles.assistantBubble, styles.assistantMuted)}>{t('assistant.emptyReply')}</p>
				)}
				{uniqueToolNames.length > 0 && (
					<p className={styles.assistantConsulted}>{t('assistant.consulted', { tools: consulted })}</p>
				)}
				{entry.proposals.map((proposal) => (
					<ProposalCard key={proposal.id} entryId={entry.id} entry={proposal} />
				))}
			</div>
		</li>
	);
}
