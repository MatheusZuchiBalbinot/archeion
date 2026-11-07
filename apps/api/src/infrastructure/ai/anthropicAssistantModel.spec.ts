import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { AssistantTool, ConversationRequest } from '../../application/ai/assistantModel';
import { AssistantFailedError } from '../../domain/errors';
import { createAnthropicAssistantModel } from './anthropicAssistantModel';

// What the Messages API would answer to each request, in its own shape.
type ProviderAnswer = { readonly kind: 'tool'; readonly id: string } | { readonly kind: 'text'; readonly text: string };

type Provider = {
	readonly fetch: typeof fetch;
	readonly requests: ReadonlyArray<Record<string, unknown>>;
};

const requestBodySchema = z.record(z.string(), z.unknown());
const ROUND_USAGE = { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const ROUNDS_IN_A_TURN = 8;
const SHORT_TURN_MS = 50;

const SEARCH_TOOL: AssistantTool = {
	name: 'search',
	description: 'Searches the drive.',
	inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
	run: () => Promise.resolve('Nothing found.'),
};

function messageOf(answer: ProviderAnswer): Record<string, unknown> {
	const isToolUse = answer.kind === 'tool';
	const content = isToolUse ? [{ type: 'tool_use', id: answer.id, name: SEARCH_TOOL.name, input: {} }] : [{ type: 'text', text: answer.text }];

	return {
		id: 'msg_test',
		type: 'message',
		role: 'assistant',
		model: 'claude-test',
		content,
		stop_reason: isToolUse ? 'tool_use' : 'end_turn',
		stop_sequence: null,
		usage: ROUND_USAGE,
	};
}

// Answers with a tool call while the request still offers tools, and in words once it does not.
function createProvider(): Provider {
	const requests: Record<string, unknown>[] = [];

	function answer(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
		// The SDK sends its body as JSON text.
		const sent = typeof init?.body === 'string' ? init.body : '{}';
		const body = requestBodySchema.parse(JSON.parse(sent));
		const isToolChoiceNone = JSON.stringify(body.tool_choice) === JSON.stringify({ type: 'none' });
		const reply: ProviderAnswer = isToolChoiceNone
			? { kind: 'text', text: 'Não achei nada.' }
			: { kind: 'tool', id: `toolu_${String(requests.length)}` };

		requests.push(body);

		return Promise.resolve(new Response(JSON.stringify(messageOf(reply)), { headers: { 'content-type': 'application/json' } }));
	}

	return { fetch: answer, requests };
}

// A provider that takes the request and never answers, as one stuck behind a network fault would.
function hangingFetch(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
	return new Promise((_resolve, reject) => {
		init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
	});
}

function conversation(tools: ReadonlyArray<AssistantTool>): ConversationRequest {
	return { systemPrompt: 'You help.', messages: [{ role: 'user', content: 'Ache o contrato.' }], tools };
}

describe('the assistant on the Messages API', () => {
	it('closes the tools on the last round, so a turn that keeps searching still ends in words', async () => {
		const provider = createProvider();
		const model = createAnthropicAssistantModel({ apiKey: 'test-key', model: 'claude-test', fetch: provider.fetch });
		const result = await model.converse(conversation([SEARCH_TOOL]));

		expect(result.text).toBe('Não achei nada.');
		expect(provider.requests).toHaveLength(ROUNDS_IN_A_TURN);
		expect(result.tokens).toEqual({ inputTokens: 100 * ROUNDS_IN_A_TURN, outputTokens: 10 * ROUNDS_IN_A_TURN });
	});

	it('fails the turn on a tool that throws, carrying the tokens its rounds were charged', async () => {
		const provider = createProvider();
		const databaseDown = new Error('connection refused');
		const brokenTool: AssistantTool = { ...SEARCH_TOOL, run: () => Promise.reject(databaseDown) };
		const model = createAnthropicAssistantModel({ apiKey: 'test-key', model: 'claude-test', fetch: provider.fetch });
		const failure = await model.converse(conversation([brokenTool])).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AssistantFailedError);
		expect(failure).toMatchObject({ spentTokens: { inputTokens: 100, outputTokens: 10 }, cause: databaseDown });
	});

	it('fails a turn whose provider never answers once the turn’s time is up', async () => {
		const modelInput = { apiKey: 'test-key', model: 'claude-test', fetch: hangingFetch, turnTimeoutMs: SHORT_TURN_MS };
		const model = createAnthropicAssistantModel(modelInput);
		const failure = await model.converse(conversation([SEARCH_TOOL])).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AssistantFailedError);
		expect(failure).toMatchObject({ message: 'The turn ran past its time', spentTokens: { inputTokens: 0, outputTokens: 0 } });
	});
});
