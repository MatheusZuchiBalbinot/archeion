import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { AssistantTool, ConversationRequest, TurnProgress } from '../../application/ai/assistantModel';
import type { FailureLog } from '../../application/shared/failureLog';
import { AssistantFailedError } from '../../domain/errors';
import { createAnthropicAssistantModel } from './anthropicAssistantModel';

// A content block the fake provider streams: words, or a call to the search tool.
type ProviderBlock = { readonly kind: 'tool'; readonly id: string } | { readonly kind: 'text'; readonly text: string };

type Provider = {
	readonly fetch: typeof fetch;
	readonly requests: ReadonlyArray<Record<string, unknown>>;
};

// The failures the adapter logs, kept to be read.
type RecordingLog = FailureLog & {
	readonly lines: ReadonlyArray<{ readonly fields: object; readonly message: string }>;
};

const requestBodySchema = z.record(z.string(), z.unknown());
const ROUND_USAGE = {
	input_tokens: 100,
	output_tokens: 10,
	cache_read_input_tokens: 0,
	cache_creation_input_tokens: 0,
};
const ROUNDS_IN_A_TURN = 8;
const SHORT_TURN_MS = 50;
const TURN_CONTEXT = 'Now is Monday, 9:00 in the person’s time zone.';
const FIELDS_SCHEMA = {
	type: 'object',
	properties: { kind: { type: 'string' } },
	required: ['kind'],
	additionalProperties: false,
};

const SEARCH_TOOL: AssistantTool = {
	name: 'search',
	description: 'Searches the drive.',
	inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
	run: () => Promise.resolve('Nothing found.'),
};

function blockEvents(block: ProviderBlock, index: number): ReadonlyArray<Record<string, unknown>> {
	if (block.kind === 'tool') {
		return [
			{
				type: 'content_block_start',
				index,
				content_block: { type: 'tool_use', id: block.id, name: SEARCH_TOOL.name, input: {} },
			},
			{ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: '{}' } },
			{ type: 'content_block_stop', index },
		];
	}

	// Two pieces, as a provider writes an answer bit by bit.
	const half = Math.floor(block.text.length / 2);

	return [
		{ type: 'content_block_start', index, content_block: { type: 'text', text: '' } },
		{ type: 'content_block_delta', index, delta: { type: 'text_delta', text: block.text.slice(0, half) } },
		{ type: 'content_block_delta', index, delta: { type: 'text_delta', text: block.text.slice(half) } },
		{ type: 'content_block_stop', index },
	];
}

// What the Messages API streams for one answer: server-sent events, each with its own name.
function streamOf(blocks: ReadonlyArray<ProviderBlock>, stopReason: string): Response {
	const start = {
		id: 'msg_test',
		type: 'message',
		role: 'assistant',
		model: 'claude-test',
		content: [],
		stop_reason: null,
		stop_sequence: null,
		usage: ROUND_USAGE,
	};
	const events = [
		{ type: 'message_start', message: start },
		...blocks.flatMap(blockEvents),
		{
			type: 'message_delta',
			delta: { stop_reason: stopReason, stop_sequence: null },
			usage: { output_tokens: ROUND_USAGE.output_tokens },
		},
		{ type: 'message_stop' },
	];
	const body = events.map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`).join('');

	return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

function bodyOf(init: RequestInit | undefined): Record<string, unknown> {
	// The SDK sends its body as JSON text.
	const sent = typeof init?.body === 'string' ? init.body : '{}';

	return requestBodySchema.parse(JSON.parse(sent));
}

// Calls the tool while the request still offers tools, and answers in words once it does not.
function createProvider(): Provider {
	const requests: Record<string, unknown>[] = [];

	function answer(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
		const body = bodyOf(init);
		const isToolChoiceNone = JSON.stringify(body['tool_choice']) === JSON.stringify({ type: 'none' });
		const blocks: ReadonlyArray<ProviderBlock> = isToolChoiceNone
			? [{ kind: 'text', text: 'Não achei nada.' }]
			: [
					{ kind: 'text', text: 'Vou procurar.' },
					{ kind: 'tool', id: `toolu_${String(requests.length)}` },
				];

		requests.push(body);

		return Promise.resolve(streamOf(blocks, isToolChoiceNone ? 'end_turn' : 'tool_use'));
	}

	return { fetch: answer, requests };
}

// Answers every request in words, stopped for the given reason, and keeps what was sent.
function stoppingProvider(stopReason: string): Provider {
	const requests: Record<string, unknown>[] = [];

	function answer(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
		requests.push(bodyOf(init));

		return Promise.resolve(streamOf([{ kind: 'text', text: 'Parcial' }], stopReason));
	}

	return { fetch: answer, requests };
}

// A provider that takes the request and never answers, as one stuck behind a network fault would.
function hangingFetch(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
	return new Promise((_resolve, reject) => {
		init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
	});
}

function recordingLog(): RecordingLog {
	const lines: Array<{ readonly fields: object; readonly message: string }> = [];

	return { lines, warn: (fields, message) => lines.push({ fields, message }) };
}

function conversation(tools: ReadonlyArray<AssistantTool>): ConversationRequest {
	return {
		systemPrompt: 'You help.',
		messages: [{ role: 'user', content: 'Ache o contrato.' }],
		tools,
		turnContext: TURN_CONTEXT,
		outputSchema: null,
		transcript: null,
		onProgress: null,
	};
}

function modelOn(
	provider: Provider,
	log: RecordingLog = recordingLog(),
): ReturnType<typeof createAnthropicAssistantModel> {
	return createAnthropicAssistantModel({
		apiKey: 'test-key',
		model: 'claude-test',
		fetch: provider.fetch,
		failureLog: log,
	});
}

describe('the assistant on the Messages API', () => {
	it('closes the tools on the last round, so a turn that keeps searching still ends in words', async () => {
		const provider = createProvider();
		const result = await modelOn(provider).converse(conversation([SEARCH_TOOL]));

		expect(result.text).toBe('Não achei nada.');
		expect(result.ending).toBe('answered');
		expect(provider.requests).toHaveLength(ROUNDS_IN_A_TURN);
		expect(result.tokens).toEqual({ inputTokens: 100 * ROUNDS_IN_A_TURN, outputTokens: 10 * ROUNDS_IN_A_TURN });
	});

	it('tells what it does as it runs: each tool as it starts and the words as they come', async () => {
		const progress: TurnProgress[] = [];
		const request: ConversationRequest = {
			...conversation([SEARCH_TOOL]),
			onProgress: (event) => progress.push(event),
		};

		await modelOn(createProvider()).converse(request);

		expect(progress.slice(0, 3)).toEqual([
			{ kind: 'text', delta: 'Vou pr' },
			{ kind: 'text', delta: 'ocurar.' },
			{ kind: 'tool', name: SEARCH_TOOL.name },
		]);
		expect(progress.at(-1)).toEqual({ kind: 'text', delta: 'ei nada.' });
	});

	// The model can then say it could not check, instead of the whole turn failing over one source.
	it('tells the model a tool failed, without its cause, and logs the cause', async () => {
		const provider = createProvider();
		const log = recordingLog();
		const databaseDown = new Error('connection refused');
		const brokenTool: AssistantTool = { ...SEARCH_TOOL, run: () => Promise.reject(databaseDown) };
		const result = await modelOn(provider, log).converse(conversation([brokenTool]));
		const secondRound = JSON.stringify(provider.requests[1]?.['messages']);

		expect(result.ending).toBe('answered');
		expect(secondRound).toContain('"is_error":true');
		expect(secondRound).not.toContain('connection refused');
		expect(log.lines[0]).toEqual({
			fields: { err: databaseDown, tool: SEARCH_TOOL.name },
			message: 'a tool of the assistant failed',
		});
	});

	// The instructions are the same on every turn, so the provider keeps them cached; the clock
	// changes, so it comes after the person's message.
	it('keeps the system prompt as given and sends the turn’s context after the person’s message', async () => {
		const provider = stoppingProvider('end_turn');

		await modelOn(provider).converse(conversation([SEARCH_TOOL]));

		expect(provider.requests[0]?.['system']).toBe('You help.');
		expect(provider.requests[0]?.['messages']).toEqual([
			{ role: 'user', content: 'Ache o contrato.' },
			{ role: 'system', content: TURN_CONTEXT },
		]);
		expect(provider.requests[0]).not.toHaveProperty('fallbacks');
	});

	it('continues a kept conversation at its end and hands it back with the turn added, summed up past a size', async () => {
		const provider = stoppingProvider('end_turn');
		const earlier = [
			{ role: 'user', content: 'Oi' },
			{ role: 'assistant', content: [{ type: 'text', text: 'Olá!' }] },
		];
		const request: ConversationRequest = { ...conversation([]), transcript: earlier };
		const result = await modelOn(provider).converse(request);

		expect(provider.requests[0]?.['messages']).toEqual([
			...earlier,
			{ role: 'user', content: 'Ache o contrato.' },
			{ role: 'system', content: TURN_CONTEXT },
		]);
		expect(provider.requests[0]?.['context_management']).toEqual({
			edits: [{ type: 'compact_20260112', trigger: { type: 'input_tokens', value: 50_000 } }],
		});
		expect(result.transcript).toEqual([
			...earlier,
			{ role: 'user', content: 'Ache o contrato.' },
			{ role: 'system', content: TURN_CONTEXT },
			{ role: 'assistant', content: [{ type: 'text', text: 'Parcial' }] },
		]);
	});

	it('sums up only a kept conversation, never a single question', async () => {
		const provider = stoppingProvider('end_turn');

		await modelOn(provider).converse(conversation([]));

		expect(provider.requests[0]).not.toHaveProperty('context_management');
	});

	it('refuses a kept conversation that holds something other than messages', async () => {
		const request: ConversationRequest = {
			...conversation([]),
			transcript: [{ role: 'user', content: 'Oi' }, 'not a message'],
		};
		const failure = await modelOn(stoppingProvider('end_turn'))
			.converse(request)
			.catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(Error);
		expect(failure).toMatchObject({ message: 'A kept conversation holds something that is not a message' });
	});

	it('asks for the JSON shape an answer must take, only when the request has one', async () => {
		const provider = stoppingProvider('end_turn');
		const model = modelOn(provider);
		const request: ConversationRequest = { ...conversation([]), turnContext: null, outputSchema: FIELDS_SCHEMA };

		await model.converse(request);
		await model.converse(conversation([]));

		expect(provider.requests[0]?.['output_config']).toEqual({
			effort: 'medium',
			format: { type: 'json_schema', schema: FIELDS_SCHEMA },
		});
		expect(provider.requests[1]?.['output_config']).toEqual({ effort: 'medium' });
	});

	it('says a turn was declined or cut off, apart from a whole answer', async () => {
		async function endingFor(stopReason: string): Promise<string> {
			return (await modelOn(stoppingProvider(stopReason)).converse(conversation([]))).ending;
		}

		expect(await endingFor('refusal')).toBe('declined');
		expect(await endingFor('max_tokens')).toBe('cutOff');
		expect(await endingFor('model_context_window_exceeded')).toBe('cutOff');
		expect(await endingFor('end_turn')).toBe('answered');
	});

	it('fails a turn whose provider never answers once the turn’s time is up', async () => {
		const modelInput = {
			apiKey: 'test-key',
			model: 'claude-test',
			fetch: hangingFetch,
			turnTimeoutMs: SHORT_TURN_MS,
			failureLog: recordingLog(),
		};
		const model = createAnthropicAssistantModel(modelInput);
		const failure = await model.converse(conversation([SEARCH_TOOL])).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AssistantFailedError);
		expect(failure).toMatchObject({
			message: 'The turn ran past its time',
			spentTokens: { inputTokens: 0, outputTokens: 0 },
		});
	});
});
