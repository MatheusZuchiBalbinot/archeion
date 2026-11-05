import type { AssistantModel, ConversationRequest } from '../application/ai/assistantModel';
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

			return { text: SCRIPTED_REPLY, toolCalls: calls.map((call) => call.tool), tokens: SCRIPTED_TOKENS };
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
