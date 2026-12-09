import type { AssistantModel, ConversationEnding, ConversationRequest } from '../application/ai/assistantModel';
import { CONVERSATION_ENDING, TURN_PROGRESS } from '../constants/archeion';
import { AssistantFailedError } from '../domain/errors';

export type ScriptedToolCall = {
	readonly tool: string;
	readonly input: unknown;
};

export type ScriptedAssistant = {
	readonly model: AssistantModel;
	// What each scripted call answered, in order.
	readonly toolResults: () => ReadonlyArray<string>;
	readonly lastRequest: () => ConversationRequest | null;
	// How many times the model was asked.
	readonly callCount: () => number;
};

export const SCRIPTED_REPLY = 'Pronto.';

// What every scripted turn says it cost, so the usage kept per day can be checked.
export const SCRIPTED_TOKENS = { inputTokens: 120, outputTokens: 30 };

/**
 * A model that calls the given tools in order, with the given input, and then answers: the real
 * tools run against the test database, and no provider is called.
 */
export function createScriptedAssistant(calls: ReadonlyArray<ScriptedToolCall>): ScriptedAssistant {
	const results: string[] = [];
	let lastRequest: ConversationRequest | null = null;
	let callCount = 0;

	const model: AssistantModel = {
		isAvailable: true,
		async converse(request) {
			lastRequest = request;
			callCount += 1;

			for (const call of calls) {
				const tool = request.tools.find((candidate) => candidate.name === call.tool);

				if (tool === undefined) {
					throw new Error(`The assistant has no tool named ${call.tool}`);
				}

				results.push(await tool.run(call.input));
			}

			// As a provider streams it: each tool as it starts, then the answer in two pieces.
			for (const call of calls) {
				request.onProgress?.({ kind: TURN_PROGRESS.tool, name: call.tool });
			}

			request.onProgress?.({ kind: TURN_PROGRESS.text, delta: SCRIPTED_REPLY.slice(0, 2) });
			request.onProgress?.({ kind: TURN_PROGRESS.text, delta: SCRIPTED_REPLY.slice(2) });

			const transcript = [
				...(request.transcript ?? []),
				...request.messages,
				{ role: 'assistant', content: SCRIPTED_REPLY },
			];
			const toolCalls = calls.map((call) => call.tool);

			return {
				text: SCRIPTED_REPLY,
				ending: CONVERSATION_ENDING.answered,
				toolCalls,
				tokens: SCRIPTED_TOKENS,
				transcript,
			};
		},
	};

	return { model, toolResults: () => [...results], lastRequest: () => lastRequest, callCount: () => callCount };
}

// What a failing turn says its earlier rounds were charged.
export const FAILED_TURN_TOKENS = { inputTokens: 900, outputTokens: 40 };

/**
 * A model whose provider fails on every turn, after rounds it charged for, as one that is down or
 * over its limits.
 */
export function createFailingAssistant(): AssistantModel {
	return {
		isAvailable: true,
		converse: () => Promise.reject(new AssistantFailedError('The model provider failed (529)', FAILED_TURN_TOKENS)),
	};
}

/**
 * A model whose provider ends every turn the given way, with the scripted cost: declined by its safety
 * rules, or cut off at the length an answer may take.
 */
export function createEndingAssistant(ending: ConversationEnding): AssistantModel {
	return {
		isAvailable: true,
		converse: (request) =>
			Promise.resolve({
				text: '',
				ending,
				toolCalls: [],
				tokens: SCRIPTED_TOKENS,
				transcript: request.transcript ?? [],
			}),
	};
}
