import type { AssistantEntry } from '@archeion/shared';

import type { AssistantConversations, ConversationKey } from './assistantConversations';

export type ManageAssistantConversationDependencies = {
	readonly conversations: AssistantConversations;
};

export type ManageAssistantConversation = {
	// The conversation as the page shows it, to pick up where it was; empty when there is none.
	readonly read: (key: ConversationKey) => Promise<ReadonlyArray<AssistantEntry>>;
	// Forgets the conversation: the next turn starts a new one.
	readonly startOver: (key: ConversationKey) => Promise<void>;
};

export function buildManageAssistantConversation({ conversations }: ManageAssistantConversationDependencies): ManageAssistantConversation {
	return {
		read: (key) => conversations.findEntries(key),
		startOver: (key) => conversations.clear(key),
	};
}
