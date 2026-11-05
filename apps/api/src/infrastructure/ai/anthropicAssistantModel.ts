import Anthropic from '@anthropic-ai/sdk';

import type { AssistantModel, AssistantTool, ConversationRequest, ConversationResult, TokenUsage } from '../../application/ai/assistantModel';
import { AssistantFailedError, AssistantUnavailableError } from '../../domain/errors';

export type AnthropicAssistantConfig = {
	readonly apiKey: string;
	readonly model: string;
};

type ToolUse = Anthropic.Beta.BetaToolUseBlock;

const MAX_OUTPUT_TOKENS = 16_000;
// Enough to read a few sources and prepare a few proposals; a turn that needs more is stuck.
const MAX_TOOL_ROUNDS = 8;
// On a policy decline the API reruns the request on a fallback model it picks by the reason.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/**
 * The assistant on Claude, through the Messages API: a loop that runs the tools the model asks for
 * and sends their results back until it answers. Only this file knows the SDK.
 */
export function createAnthropicAssistantModel(config: AnthropicAssistantConfig): AssistantModel {
	const client = new Anthropic({ apiKey: config.apiKey });

	async function converse(request: ConversationRequest): Promise<ConversationResult> {
		const tools = request.tools.map(toAnthropicTool);
		const messages: Anthropic.Beta.BetaMessageParam[] = request.messages.map((message) => ({ role: message.role, content: message.content }));
		const toolCalls: string[] = [];
		let text = '';
		let tokens: TokenUsage = { inputTokens: 0, outputTokens: 0 };

		for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
			const response = await createMessage(request.systemPrompt, tools, messages, tokens);
			const toolUses = response.content.filter(isToolUse);

			text = textOf(response);
			tokens = addUsage(tokens, response.usage);

			// An answer, a decline ("refusal") or a cut-off reply: the turn ends with what came.
			if (response.stop_reason !== 'tool_use' || toolUses.length === 0) {
				return { text, toolCalls, tokens };
			}

			// The whole content goes back, thinking and fallback blocks included, as the API asks.
			messages.push({ role: 'assistant', content: response.content });
			toolCalls.push(...toolUses.map((toolUse) => toolUse.name));

			const results = await Promise.all(toolUses.map((toolUse) => runTool(toolUse, request.tools)));

			// All results in one message: split, the model learns to stop calling tools in parallel.
			messages.push({ role: 'user', content: results });
		}

		return { text, toolCalls, tokens };
	}

	// `spentTokens`: what the turn's earlier rounds were charged, carried by a failure so it still counts.
	async function createMessage(
		system: string,
		tools: ReadonlyArray<Anthropic.Beta.BetaTool>,
		messages: ReadonlyArray<Anthropic.Beta.BetaMessageParam>,
		spentTokens: TokenUsage,
	): Promise<Anthropic.Beta.BetaMessage> {
		const params: Anthropic.Beta.MessageCreateParamsNonStreaming = {
			model: config.model,
			max_tokens: MAX_OUTPUT_TOKENS,
			system,
			tools: [...tools],
			messages: [...messages],
			// A chat with a few tools: the default depth, set here since it differs between models.
			output_config: { effort: 'medium' },
			// The tools come first and never change, so later rounds and turns read them from cache.
			cache_control: { type: 'ephemeral' },
			betas: [FALLBACK_BETA],
			fallbacks: 'default',
		};

		try {
			return await client.beta.messages.create(params);
		} catch (error) {
			throw translateProviderError(error, spentTokens);
		}
	}

	return { isAvailable: true, converse };
}

// The model's input is untrusted: each tool validates it and answers in words. A tool that throws
// is a fault of ours (the database, say) and fails the turn, so it reaches the logs.
async function runTool(toolUse: ToolUse, tools: ReadonlyArray<AssistantTool>): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
	const tool = tools.find((candidate) => candidate.name === toolUse.name);

	if (tool === undefined) {
		return { type: 'tool_result', tool_use_id: toolUse.id, content: `There is no tool named ${toolUse.name}.`, is_error: true };
	}

	return { type: 'tool_result', tool_use_id: toolUse.id, content: await tool.run(toolUse.input) };
}

function toAnthropicTool(tool: AssistantTool): Anthropic.Beta.BetaTool {
	// strict: the model's arguments always match the schema's shape; the tool still checks values.
	return { name: tool.name, description: tool.description, input_schema: tool.inputSchema, strict: true };
}

function translateProviderError(error: unknown, spentTokens: TokenUsage): unknown {
	const isRefusedCredential = error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError;

	if (isRefusedCredential) {
		return new AssistantUnavailableError('The model provider refused the API key');
	}

	if (error instanceof Anthropic.APIError) {
		return new AssistantFailedError(`The model provider failed (${String(error.status ?? 'no status')})`, spentTokens);
	}

	return error;
}

function addUsage(total: TokenUsage, usage: Anthropic.Beta.BetaUsage): TokenUsage {
	const cached = (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);

	return { inputTokens: total.inputTokens + usage.input_tokens + cached, outputTokens: total.outputTokens + usage.output_tokens };
}

function isToolUse(block: Anthropic.Beta.BetaContentBlock): block is ToolUse {
	return block.type === 'tool_use';
}

function textOf(message: Anthropic.Beta.BetaMessage): string {
	return message.content
		.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
		.map((block) => block.text)
		.join('\n\n')
		.trim();
}
