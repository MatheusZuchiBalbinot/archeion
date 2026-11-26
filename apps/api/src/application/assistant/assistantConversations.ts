import type { AssistantEntry, UserId } from '@archeion/shared';

import type { CONVERSATION_SCOPE } from '../../constants/archeion';
import type { ModelTranscript } from '../ai/assistantModel';

// Whose conversation: the person's own, or, for the shared demonstration, one session's, so its
// visitors never read each other's.
export type ConversationScope =
	{ readonly kind: typeof CONVERSATION_SCOPE.account } | { readonly kind: typeof CONVERSATION_SCOPE.session; readonly sessionId: string };

export type ConversationKey = {
	readonly ownerId: UserId;
	readonly scope: ConversationScope;
};

export type ClaimedConversation = {
	readonly id: string;
	readonly transcript: ModelTranscript;
	readonly entries: ReadonlyArray<AssistantEntry>;
};

export type ConversationTurn = {
	readonly id: string;
	readonly ownerId: UserId;
	readonly transcript: ModelTranscript;
	readonly entries: ReadonlyArray<AssistantEntry>;
};

export interface AssistantConversations {
	// Marks a turn as on its way, making the conversation if there is none, in one statement: null
	// while another turn holds it. A mark older than `staleAfterSeconds` was left by a turn that died.
	claim(key: ConversationKey, staleAfterSeconds: number): Promise<ClaimedConversation | null>;
	// Keeps what the turn added and lets the conversation take the next one.
	saveTurn(turn: ConversationTurn): Promise<void>;
	// Lets the conversation go without changing it, after a turn that failed.
	release(id: string, ownerId: UserId): Promise<void>;
	findEntries(key: ConversationKey): Promise<ReadonlyArray<AssistantEntry>>;
	clear(key: ConversationKey): Promise<void>;
	// For the retention: conversations untouched since `before`, a batch at a time.
	deleteOlderThan(before: Date, limit: number): Promise<number>;
}
