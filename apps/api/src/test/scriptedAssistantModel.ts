import type { AssistantModel, ConversationRequest } from '../application/assistant/assistantModel';

export type ScriptedToolCall = {
	readonly tool: string;
	readonly input: unknown;
};

export type ScriptedAssistant = {
	readonly model: AssistantModel;
	// What each scripted call answered, in order.
	readonly toolResults: () => ReadonlyArray<string>;
	readonly lastRequest: () => ConversationRequest | null;
};

export const SCRIPTED_REPLY = 'Pronto.';

/**
 * A model that calls the given tools in order, with the given input, and then answers: the real
 * tools run against the test database, and no provider is called.
 */
export function createScriptedAssistant(calls: ReadonlyArray<ScriptedToolCall>): ScriptedAssistant {
	const results: string[] = [];
	let lastRequest: ConversationRequest | null = null;

	const model: AssistantModel = {
		async converse(request) {
			lastRequest = request;

			for (const call of calls) {
				const tool = request.tools.find((candidate) => candidate.name === call.tool);

				if (tool === undefined) {
					throw new Error(`The assistant has no tool named ${call.tool}`);
				}

				results.push(await tool.run(call.input));
			}

			return { text: SCRIPTED_REPLY, toolCalls: calls.map((call) => call.tool) };
		},
	};

	return { model, toolResults: () => [...results], lastRequest: () => lastRequest };
}
