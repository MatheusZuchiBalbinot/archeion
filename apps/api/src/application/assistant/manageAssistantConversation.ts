import type { AssistantEntry } from '@archeion/shared';

import type { AssistantConversations, ConversationKey } from './assistantConversations';

export type ManageAssistantConversationDependencies = {
	readonly conversations: AssistantConversations;
};

export type ManageAssistantConversation = {
	// Empty when there is none.
	readonly read: (key: ConversationKey) => Promise<ReadonlyArray<AssistantEntry>>;
	// The next turn starts a new one.
	readonly startOver: (key: ConversationKey) => Promise<void>;
};

export function buildManageAssistantConversation({
	conversations,
}: ManageAssistantConversationDependencies): ManageAssistantConversation {
	return {
		read: (key) => conversations.findEntries(key),
		startOver: (key) => conversations.clear(key),
	};
}
