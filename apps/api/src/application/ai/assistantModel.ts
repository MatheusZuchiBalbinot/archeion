import type { AssistantMessage } from '@archeion/shared';

import type { CONVERSATION_ENDING, TURN_PROGRESS } from '../../constants/archeion';

// Provider agnostic: an adapter translates it to its provider's tool format.
export type ToolProperty =
	| { readonly type: 'string'; readonly description: string; readonly enum?: ReadonlyArray<string> }
	| { readonly type: 'integer'; readonly description: string; readonly minimum: number }
	| { readonly type: 'array'; readonly description: string; readonly items: { readonly type: 'string' }; readonly maxItems: number };

export type ToolInputSchema = {
	readonly type: 'object';
	readonly properties: Readonly<Record<string, ToolProperty>>;
	// Every property: strict tool schemas leave nothing optional.
	readonly required: ReadonlyArray<string>;
	readonly additionalProperties: false;
};

export type AssistantTool = {
	readonly name: string;
	readonly description: string;
	readonly inputSchema: ToolInputSchema;
	// Validates its own input (a model can send any shape) and answers in words the model reads.
	readonly run: (input: unknown) => Promise<string>;
};

// A JSON Schema the whole answer must match, for an answer that is data rather than words.
export type OutputSchema = Readonly<Record<string, unknown>>;

// The provider's own record of a conversation, every turn as it went: kept as it came and handed back
// as it was, since the provider checks that a conversation only grows at its end. Only the adapter
// reads inside it.
export type ModelTranscript = ReadonlyArray<unknown>;

export type TurnProgress =
	{ readonly kind: typeof TURN_PROGRESS.text; readonly delta: string } | { readonly kind: typeof TURN_PROGRESS.tool; readonly name: string };

export type ConversationRequest = {
	// The same on every turn, so the provider keeps it cached: nothing in it may change per request.
	readonly systemPrompt: string;
	readonly messages: ReadonlyArray<AssistantMessage>;
	readonly tools: ReadonlyArray<AssistantTool>;
	// What changes from one turn to the next (the clock), given after the person's last message.
	readonly turnContext: string | null;
	readonly outputSchema: OutputSchema | null;
	// The conversation so far, which `messages` continues; null for a single question with no history.
	readonly transcript: ModelTranscript | null;
	// Told as the turn runs; null when nobody watches it.
	readonly onProgress: ((progress: TurnProgress) => void) | null;
};

export type ConversationEnding = (typeof CONVERSATION_ENDING)[keyof typeof CONVERSATION_ENDING];

export type TokenUsage = {
	// Read from the cache or not: all the input the turn sent.
	readonly inputTokens: number;
	readonly outputTokens: number;
};

export type ConversationResult = {
	readonly text: string;
	readonly ending: ConversationEnding;
	// In the order they were called.
	readonly toolCalls: ReadonlyArray<string>;
	// Over every round of the turn.
	readonly tokens: TokenUsage;
	// The conversation with this turn at its end, to keep and hand back on the next turn.
	readonly transcript: ModelTranscript;
};

/**
 * A language model that converses and calls tools until it has its answer. Throws
 * AssistantUnavailableError when it cannot be used at all, AssistantFailedError when a turn failed.
 */
export interface AssistantModel {
	// False when no provider is set up: nothing is asked of it, and nothing counts on the quota.
	readonly isAvailable: boolean;
	converse(request: ConversationRequest): Promise<ConversationResult>;
}
