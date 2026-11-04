import type { AssistantMessage } from '@archeion/shared';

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

export type ConversationRequest = {
	readonly systemPrompt: string;
	readonly messages: ReadonlyArray<AssistantMessage>;
	readonly tools: ReadonlyArray<AssistantTool>;
};

export type TokenUsage = {
	// Read from the cache or not: all the input the turn sent.
	readonly inputTokens: number;
	readonly outputTokens: number;
};

export type ConversationResult = {
	// Empty when the model declined to answer.
	readonly text: string;
	// In the order they were called.
	readonly toolCalls: ReadonlyArray<string>;
	// Over every round of the turn.
	readonly tokens: TokenUsage;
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
