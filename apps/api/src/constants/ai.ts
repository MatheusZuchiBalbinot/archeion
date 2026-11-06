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
