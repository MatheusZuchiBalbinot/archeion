export const MODEL_BLOCK = { text: 'text', tool_use: 'tool_use' } as const;

export const MODEL_STREAM_EVENT = {
	content_block_start: 'content_block_start',
	content_block_delta: 'content_block_delta',
} as const;

export const MODEL_DELTA = { text_delta: 'text_delta' } as const;

export const STOP_REASON = {
	end_turn: 'end_turn',
	max_tokens: 'max_tokens',
	model_context_window_exceeded: 'model_context_window_exceeded',
	pause_turn: 'pause_turn',
	refusal: 'refusal',
	stop_sequence: 'stop_sequence',
	tool_use: 'tool_use',
} as const;

export const CONVERSATION_ENDING = { answered: 'answered', declined: 'declined', cutOff: 'cutOff' } as const;

export const TURN_PROGRESS = { text: 'text', tool: 'tool' } as const;

// `session`: the shared demonstration's, one per session.
export const CONVERSATION_SCOPE = { account: 'account', session: 'session' } as const;

// All accounts together in a UTC day; past it the assistant is off for everyone until the next day. About twenty people
// at their daily limit.
export const AI_BUDGET_PER_DAY = { maxRequests: 2_000, maxTokens: 60_000_000 } as const;

export const JSON_TYPE = { array: 'array', integer: 'integer', string: 'string' } as const;
