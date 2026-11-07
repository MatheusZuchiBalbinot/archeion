import Anthropic from '@anthropic-ai/sdk';

import type { AssistantModel, AssistantTool, ConversationRequest, ConversationResult, TokenUsage } from '../../application/ai/assistantModel';
import { MODEL_BLOCK, STOP_REASON } from '../../constants/archeion';
import { AssistantFailedError, AssistantUnavailableError } from '../../domain/errors';

export type AnthropicAssistantConfig = {
	readonly apiKey: string;
	readonly model: string;
	// Where the SDK sends its requests; the tests answer in the provider's place.
	readonly fetch?: typeof fetch;
	// How long a whole turn may take; the tests shorten it.
	readonly turnTimeoutMs?: number;
};

type ToolUse = Anthropic.Beta.BetaToolUseBlock;

// One request of the turn. `spentTokens`: what its earlier rounds were charged, carried by a failure
// so it still counts.
type Step = {
	readonly system: string;
	readonly tools: ReadonlyArray<Anthropic.Beta.BetaTool>;
	readonly messages: ReadonlyArray<Anthropic.Beta.BetaMessageParam>;
	readonly spentTokens: TokenUsage;
	readonly isLastRound: boolean;
	// Fires when the turn's time is up, ending the request in flight.
	readonly deadline: AbortSignal;
};

const MAX_OUTPUT_TOKENS = 16_000;
// Enough to read a few sources and prepare a few proposals; a turn that needs more is stuck.
// The last round offers no tool, so the turn always ends in words.
const MAX_TOOL_ROUNDS = 8;
// On a policy decline the API reruns the request on a fallback model it picks by the reason.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
// One request may write up to MAX_OUTPUT_TOKENS, a few minutes at worst; the SDK's own default (ten
// minutes, retried twice) would hold the person's request far longer than anyone waits.
const REQUEST_TIMEOUT_MS = 180_000;
const MAX_RETRIES = 1;
// The whole turn, every round and tool included: past it the person gets a failure, not a spinner.
const TURN_TIMEOUT_MS = 300_000;

/**
 * The assistant on Claude, through the Messages API: a loop that runs the tools the model asks for
 * and sends their results back until it answers. Only this file knows the SDK.
 */
export function createAnthropicAssistantModel(config: AnthropicAssistantConfig): AssistantModel {
	const client = new Anthropic({ apiKey: config.apiKey, fetch: config.fetch, timeout: REQUEST_TIMEOUT_MS, maxRetries: MAX_RETRIES });
	const turnTimeoutMs = config.turnTimeoutMs ?? TURN_TIMEOUT_MS;

	async function converse(request: ConversationRequest): Promise<ConversationResult> {
		const tools = request.tools.map(toAnthropicTool);
		const messages: Anthropic.Beta.BetaMessageParam[] = request.messages.map((message) => ({ role: message.role, content: message.content }));
		const toolCalls: string[] = [];
		let text = '';
		let tokens: TokenUsage = { inputTokens: 0, outputTokens: 0 };
		const deadline = AbortSignal.timeout(turnTimeoutMs);

		for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
			const isLastRound = round === MAX_TOOL_ROUNDS - 1;
			const step: Step = { system: request.systemPrompt, tools, messages, spentTokens: tokens, isLastRound, deadline };
			const response = await createMessage(step);
			const toolUses = response.content.filter(isToolUse);

			text = textOf(response);
			tokens = addUsage(tokens, response.usage);

			// An answer, a decline ("refusal") or a cut-off reply: the turn ends with what came.
			if (response.stop_reason !== STOP_REASON.tool_use || toolUses.length === 0) {
				return { text, toolCalls, tokens };
			}

			// The whole content goes back, thinking and fallback blocks included, as the API asks.
			messages.push({ role: 'assistant', content: response.content });
			toolCalls.push(...toolUses.map((toolUse) => toolUse.name));

			const results = await runTools(toolUses, request.tools, tokens);

			// The tools may have used up the time left: no new round starts past the deadline.
			if (deadline.aborted) {
				throw new AssistantFailedError('The turn ran past its time', tokens);
			}

			// All results in one message: split, the model learns to stop calling tools in parallel.
			messages.push({ role: 'user', content: [...results] });
		}

		return { text, toolCalls, tokens };
	}

	async function createMessage(step: Step): Promise<Anthropic.Beta.BetaMessage> {
		// Still listed on the last round, so the cached prefix holds; only their use is closed.
		const toolChoice: Anthropic.Beta.BetaToolChoice = step.isLastRound ? { type: 'none' } : { type: 'auto' };
		const params: Anthropic.Beta.MessageCreateParamsNonStreaming = {
			model: config.model,
			max_tokens: MAX_OUTPUT_TOKENS,
			system: step.system,
			tools: [...step.tools],
			tool_choice: toolChoice,
			messages: [...step.messages],
			// A chat with a few tools: the default depth, set here since it differs between models.
			output_config: { effort: 'medium' },
			// The tools come first and never change, so later rounds and turns read them from cache.
			cache_control: { type: 'ephemeral' },
			betas: [FALLBACK_BETA],
			fallbacks: 'default',
		};

		try {
			return await client.beta.messages.create(params, { signal: step.deadline });
		} catch (error) {
			if (step.deadline.aborted) {
				throw new AssistantFailedError('The turn ran past its time', step.spentTokens, { cause: error });
			}

			throw translateProviderError(error, step.spentTokens);
		}
	}

	return { isAvailable: true, converse };
}

// A tool that throws is a fault of ours (the database, say): it fails the turn, with its cause for the
// logs and the rounds already paid for, so they still count.
async function runTools(
	toolUses: ReadonlyArray<ToolUse>,
	tools: ReadonlyArray<AssistantTool>,
	spentTokens: TokenUsage,
): Promise<ReadonlyArray<Anthropic.Beta.BetaToolResultBlockParam>> {
	try {
		return await Promise.all(toolUses.map((toolUse) => runTool(toolUse, tools)));
	} catch (error) {
		throw new AssistantFailedError('A tool of the assistant failed', spentTokens, { cause: error });
	}
}

// The model's input is untrusted: each tool validates it and answers in words.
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
	return block.type === MODEL_BLOCK.tool_use;
}

function textOf(message: Anthropic.Beta.BetaMessage): string {
	return message.content
		.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === MODEL_BLOCK.text)
		.map((block) => block.text)
		.join('\n\n')
		.trim();
}
