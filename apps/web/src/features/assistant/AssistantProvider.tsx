import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState, type ReactElement, type ReactNode } from 'react';

import { CHAT_ROLE, STREAM_EVENT, type AssistantReply } from '@archeion/shared';

import { getAssistantConversation, startAssistantConversationOver, streamAssistantTurn, type TurnProgressEvent } from '@/api/assistantApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { assertUnreachable } from '@/lib/assertUnreachable';

import { chatEntriesOf, proposalOutcomesOf, type ChatEntry, type ProposalState } from './assistantConversation/assistantConversation';
import { AssistantContext, type AssistantConversation, type LiveTurn } from './assistantContext';

type AssistantProviderProps = {
	readonly children: ReactNode;
};

type ProposalUpdate = {
	readonly entry: ChatEntry;
	readonly entryId: number;
	readonly proposalId: number;
	readonly state: ProposalState;
};

// What the last message sent was, to send it again after a failure.
type Question = {
	readonly message: string;
	readonly proposalOutcomes: ReadonlyArray<string>;
};

const NO_LIVE_TURN: LiveTurn = { text: '', tool: null };

/**
 * Holds the conversation for the signed-in session (the layout remounts it for another person). The
 * API keeps it too: the page asks for it once, to pick up where it was. An answer that arrives after
 * the person started over belongs to the old conversation and is dropped.
 */
export default function AssistantProvider({ children }: AssistantProviderProps): ReactElement {
	const queryClient = useQueryClient();
	const [entries, setEntries] = useState<ReadonlyArray<ChatEntry>>([]);
	const [isWaiting, setIsWaiting] = useState(false);
	const [live, setLive] = useState<LiveTurn>(NO_LIVE_TURN);
	const [error, setError] = useState<ApiErrorCode | null>(null);
	const nextIdRef = useRef(0);
	const generationRef = useRef(0);
	const hasRestoredRef = useRef(false);
	const lastQuestionRef = useRef<Question | null>(null);

	const nextId = useCallback((): number => {
		nextIdRef.current += 1;

		return nextIdRef.current;
	}, []);

	// Once per session: the conversation kept by the API, unless one already started on this page.
	const restore = useCallback(async (): Promise<void> => {
		if (hasRestoredRef.current) {
			return;
		}

		hasRestoredRef.current = true;

		const generation = generationRef.current;
		const result = await getAssistantConversation();
		const isStale = !result.ok || generation !== generationRef.current;

		if (isStale) {
			return;
		}

		setEntries((current) => (current.length === 0 ? chatEntriesOf(result.data.entries, nextId) : current));
	}, [nextId]);

	function handleProgress(event: TurnProgressEvent): void {
		switch (event.type) {
			case STREAM_EVENT.text:
				setLive((current) => ({ ...current, text: current.text + event.delta }));

				return;
			// What came before a tool was the model saying what it would do: the answer starts after it.
			case STREAM_EVENT.tool:
				setLive({ text: '', tool: event.name });

				return;
			default:
				assertUnreachable(event);
		}
	}

	async function ask(question: Question): Promise<void> {
		const generation = generationRef.current;
		const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

		lastQuestionRef.current = question;
		setIsWaiting(true);
		setLive(NO_LIVE_TURN);
		setError(null);

		const request = { message: question.message, proposalOutcomes: [...question.proposalOutcomes], timeZone };
		const result = await streamAssistantTurn(request, (event) => {
			if (generation === generationRef.current) {
				handleProgress(event);
			}
		});

		// Counted on the day's allowance even when it failed.
		void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage });

		if (generation !== generationRef.current) {
			return;
		}

		setIsWaiting(false);
		setLive(NO_LIVE_TURN);

		if (!result.ok) {
			setError(result.error);

			return;
		}

		setEntries((current) => [...current, toAnswer(result.data)]);
	}

	function toAnswer(reply: AssistantReply): ChatEntry {
		const proposals = reply.proposals.map((proposal) => ({ id: nextId(), proposal, state: { status: STATUS.pending } as const }));

		return { id: nextId(), role: CHAT_ROLE.assistant, content: reply.reply, toolCalls: reply.toolCalls, proposals };
	}

	function send(text: string): void {
		const question: Question = { message: text, proposalOutcomes: proposalOutcomesOf(entries) };

		setEntries((current) => [...current, { id: nextId(), role: CHAT_ROLE.user, content: text }]);
		void ask(question);
	}

	// The API kept nothing of a turn that failed: the same message goes again.
	function retry(): void {
		const question = lastQuestionRef.current;

		if (question !== null) {
			void ask(question);
		}
	}

	async function startOver(): Promise<void> {
		generationRef.current += 1;
		lastQuestionRef.current = null;
		setEntries([]);
		setIsWaiting(false);
		setLive(NO_LIVE_TURN);
		setError(null);

		const result = await startAssistantConversationOver();

		if (!result.ok) {
			setError(result.error);
		}
	}

	function setProposalState(entryId: number, proposalId: number, state: ProposalState): void {
		setEntries((current) => current.map((entry) => withProposalState({ entry, entryId, proposalId, state })));
	}

	const conversation: AssistantConversation = {
		entries,
		isWaiting,
		live,
		error,
		send,
		retry,
		startOver: () => void startOver(),
		restore,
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
