// What the model provider answers with: the kind of each content block and why a turn stopped.

export const MODEL_BLOCK = { text: 'text', tool_use: 'tool_use' } as const;

export const STOP_REASON = {
	end_turn: 'end_turn',
	max_tokens: 'max_tokens',
	pause_turn: 'pause_turn',
	refusal: 'refusal',
	stop_sequence: 'stop_sequence',
	tool_use: 'tool_use',
} as const;

// What the whole service may ask of the model in a UTC day, all accounts together: past it the
// assistant is off for everyone until the next day. About twenty people at their daily limit.
export const AI_BUDGET_PER_DAY = { maxRequests: 2_000, maxTokens: 60_000_000 } as const;

// The JSON Schema types a tool's field can have, as the model is told them.
export const JSON_TYPE = { array: 'array', integer: 'integer', string: 'string' } as const;
