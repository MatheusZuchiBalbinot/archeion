import { createContext, useContext } from 'react';

import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

import type { ChatEntry, ProposalState } from './domain/assistantConversation/assistantConversation';

export type AssistantConversation = {
	readonly entries: ReadonlyArray<ChatEntry>;
	readonly isWaiting: boolean;
	// Why the last message got no answer; null once one comes or the conversation starts over.
	readonly error: ApiErrorCode | null;
	readonly send: (text: string) => void;
	// Asks again for the last message, after a failure.
	readonly retry: () => void;
	readonly startOver: () => void;
	readonly setProposalState: (entryId: number, proposalId: number, state: ProposalState) => void;
};

export const AssistantContext = createContext<AssistantConversation | null>(null);

/**
 * The conversation with the assistant: kept while the person moves between pages, gone when they
 * sign out or start over. Never stored: it lives only in this tab.
 */
export function useAssistant(): AssistantConversation {
	const conversation = useContext(AssistantContext);

	if (conversation === null) {
		throw new Error('useAssistant must be used inside AssistantProvider');
	}

	return conversation;
}
