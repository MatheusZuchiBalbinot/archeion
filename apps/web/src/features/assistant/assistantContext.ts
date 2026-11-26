import { createContext, useContext } from 'react';

import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

import type { ChatEntry, ProposalState } from './assistantConversation/assistantConversation';

// The turn on its way: the answer's words so far, and the tool the model is using, if any.
export type LiveTurn = {
	readonly text: string;
	readonly tool: string | null;
};

export type AssistantConversation = {
	readonly entries: ReadonlyArray<ChatEntry>;
	readonly isWaiting: boolean;
	readonly live: LiveTurn;
	// Why the last message got no answer; null once one comes or the conversation starts over.
	readonly error: ApiErrorCode | null;
	readonly send: (text: string) => void;
	// Asks again for the last message, after a failure.
	readonly retry: () => void;
	// Forgets the conversation, here and where the API keeps it.
	readonly startOver: () => void;
	// Picks up the conversation the API kept; called by the page, once per session.
	readonly restore: () => Promise<void>;
	readonly setProposalState: (entryId: number, proposalId: number, state: ProposalState) => void;
};

export const AssistantContext = createContext<AssistantConversation | null>(null);

/**
 * The conversation with the assistant: kept by the API, picked up after a reload, gone when the
 * person starts over (or, on the shared demonstration, when the visit ends).
 */
export function useAssistant(): AssistantConversation {
	const conversation = useContext(AssistantContext);

	if (conversation === null) {
		throw new Error('useAssistant must be used inside AssistantProvider');
	}

	return conversation;
}
