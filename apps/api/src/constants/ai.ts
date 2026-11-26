// What the model provider answers with: the kind of each content block and why a turn stopped.

export const MODEL_BLOCK = { text: 'text', tool_use: 'tool_use' } as const;

// The events of a streamed answer the assistant reads, and the kind of piece that carries words.
export const MODEL_STREAM_EVENT = { content_block_start: 'content_block_start', content_block_delta: 'content_block_delta' } as const;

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

// How a turn with the model ended: with an answer, declined by the provider's safety rules, or cut off
// at the length an answer may take.
export const CONVERSATION_ENDING = { answered: 'answered', declined: 'declined', cutOff: 'cutOff' } as const;

// What the person sees of a turn while it runs: the answer's text as it is written, and each tool.
export const TURN_PROGRESS = { text: 'text', tool: 'tool' } as const;

// Whose an assistant conversation is: the person's, or one session's (the shared demonstration).
export const CONVERSATION_SCOPE = { account: 'account', session: 'session' } as const;

// What the whole service may ask of the model in a UTC day, all accounts together: past it the
// assistant is off for everyone until the next day. About twenty people at their daily limit.
export const AI_BUDGET_PER_DAY = { maxRequests: 2_000, maxTokens: 60_000_000 } as const;

// The JSON Schema types a tool's field can have, as the model is told them.
export const JSON_TYPE = { array: 'array', integer: 'integer', string: 'string' } as const;
