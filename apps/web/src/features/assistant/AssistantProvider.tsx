import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactElement, type ReactNode } from 'react';

import { CHAT_ROLE, MAX_ASSISTANT_MESSAGES, type AssistantReply } from '@archeion/shared';

import { sendAssistantTurn } from '@/api/assistantApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

import { messagesForTurn, type ChatEntry, type ProposalState } from './assistantConversation/assistantConversation';
import { AssistantContext, type AssistantConversation } from './assistantContext';

type AssistantProviderProps = {
	readonly children: ReactNode;
};

type ProposalUpdate = {
	readonly entry: ChatEntry;
	readonly entryId: number;
	readonly proposalId: number;
	readonly state: ProposalState;
};

/**
 * Holds the conversation for the signed-in session (the layout remounts it for another person).
 * An answer that arrives after the person started over belongs to the old conversation and is
 * dropped.
 */
export default function AssistantProvider({ children }: AssistantProviderProps): ReactElement {
	const queryClient = useQueryClient();
	const [entries, setEntries] = useState<ReadonlyArray<ChatEntry>>([]);
	const [isWaiting, setIsWaiting] = useState(false);
	const [error, setError] = useState<ApiErrorCode | null>(null);
	const nextIdRef = useRef(0);
	const generationRef = useRef(0);

	function nextId(): number {
		nextIdRef.current += 1;

		return nextIdRef.current;
	}

	async function ask(conversation: ReadonlyArray<ChatEntry>): Promise<void> {
		const generation = generationRef.current;
		const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

		setIsWaiting(true);
		setError(null);

		const result = await sendAssistantTurn({ messages: [...messagesForTurn(conversation, MAX_ASSISTANT_MESSAGES)], timeZone });

		// Counted on the day's allowance even when it failed.
		void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage });

		if (generation !== generationRef.current) {
			return;
		}

		setIsWaiting(false);

		if (!result.ok) {
			setError(result.error);

			return;
		}

		setEntries((current) => [...current, toAnswer(result.data)]);
	}

	function toAnswer(reply: AssistantReply): ChatEntry {
		const proposals = reply.proposals.map((proposal) => ({ id: nextId(), proposal, state: { status: 'pending' } as const }));

		return { id: nextId(), role: 'assistant', content: reply.reply, toolCalls: reply.toolCalls, proposals };
	}

	function send(text: string): void {
		const question: ChatEntry = { id: nextId(), role: 'user', content: text };
		const conversation = [...entries, question];

		setEntries(conversation);
		void ask(conversation);
	}

	function startOver(): void {
		generationRef.current += 1;
		setEntries([]);
		setIsWaiting(false);
		setError(null);
	}

	function setProposalState(entryId: number, proposalId: number, state: ProposalState): void {
		setEntries((current) => current.map((entry) => withProposalState({ entry, entryId, proposalId, state })));
	}

	const conversation: AssistantConversation = {
		entries,
		isWaiting,
		error,
		send,
		retry: () => void ask(entries),
		startOver,
		setProposalState,
	};

	return <AssistantContext value={conversation}>{children}</AssistantContext>;
}

function withProposalState({ entry, entryId, proposalId, state }: ProposalUpdate): ChatEntry {
	if (entry.role !== CHAT_ROLE.assistant || entry.id !== entryId) {
		return entry;
	}

	const proposals = entry.proposals.map((proposalEntry) => (proposalEntry.id === proposalId ? { ...proposalEntry, state } : proposalEntry));

	return { ...entry, proposals };
}
