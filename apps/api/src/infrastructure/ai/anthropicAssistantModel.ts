import Anthropic from '@anthropic-ai/sdk';

import type {
	AssistantModel,
	AssistantTool,
	ConversationEnding,
	ConversationRequest,
	ConversationResult,
	ModelTranscript,
	TokenUsage,
} from '../../application/ai/assistantModel';
import type { FailureLog } from '../../application/shared/failureLog';
import { CONVERSATION_ENDING, MODEL_BLOCK, MODEL_DELTA, MODEL_STREAM_EVENT, STOP_REASON, TURN_PROGRESS } from '../../constants/archeion';
import { AssistantFailedError, AssistantUnavailableError } from '../../domain/errors';

export type AnthropicAssistantConfig = {
	readonly apiKey: string;
	readonly model: string;
	// Where a tool that failed on our side is told; the model only hears that it failed.
	readonly failureLog: FailureLog;
	// Where the SDK sends its requests; the tests answer in the provider's place.
	readonly fetch?: typeof fetch;
	// How long a whole turn may take; the tests shorten it.
	readonly turnTimeoutMs?: number;
};

type Message = Anthropic.Beta.BetaMessageParam;

// One request of the turn. `spentTokens`: what its earlier rounds were charged, carried by a failure
// so it still counts.
type Step = {
	readonly request: ConversationRequest;
	readonly tools: ReadonlyArray<Anthropic.Beta.BetaTool>;
	readonly messages: ReadonlyArray<Message>;
	readonly spentTokens: TokenUsage;
	readonly isLastRound: boolean;
	// Fires when the turn's time is up, ending the request in flight.
	readonly deadline: AbortSignal;
};

const MAX_OUTPUT_TOKENS = 16_000;
// Enough to read a few sources and prepare a few proposals; a turn that needs more is stuck.
// The last round offers no tool, so the turn always ends in words.
const MAX_TOOL_ROUNDS = 8;
// One request may write up to MAX_OUTPUT_TOKENS, a few minutes at worst; the SDK's own default (ten
// minutes, retried twice) would hold the person's request far longer than anyone waits.
const REQUEST_TIMEOUT_MS = 180_000;
const MAX_RETRIES = 1;
// The whole turn, every round and tool included: past it the person gets a failure, not a spinner.
const TURN_TIMEOUT_MS = 300_000;
// What the model reads when one of our tools fails: enough to say so, nothing of the cause.
const TOOL_FAILED = 'This tool failed on the server. Tell the person you could not check this right now, and do not guess the answer.';
// A long conversation is summed up by the provider once its input reaches this many tokens (the
// lowest it allows): the turns stay cheap, and well below the size where Haiku's price per token rises.
const COMPACTION_BETA = 'compact-2026-01-12';
const COMPACTION_TRIGGER_TOKENS = 50_000;
const CONVERSATION_ROLES: ReadonlySet<unknown> = new Set(['user', 'assistant', 'system']);

/**
 * The assistant on Claude, through the Messages API: a loop that runs the tools the model asks for
 * and sends their results back until it answers, streaming each round so the person sees the answer
 * as it is written. Only this file knows the SDK.
 */
export function createAnthropicAssistantModel(config: AnthropicAssistantConfig): AssistantModel {
	const client = new Anthropic({ apiKey: config.apiKey, fetch: config.fetch, timeout: REQUEST_TIMEOUT_MS, maxRetries: MAX_RETRIES });
	const turnTimeoutMs = config.turnTimeoutMs ?? TURN_TIMEOUT_MS;

	async function converse(request: ConversationRequest): Promise<ConversationResult> {
		const tools = request.tools.map(toAnthropicTool);
		// The conversation only grows at its end: what was kept, the new message, then the turn's context.
		const messages: Message[] = [...transcriptOf(request.transcript), ...request.messages.map(toMessage), ...turnContextOf(request)];
		const toolCalls: string[] = [];
		let text = '';
		let tokens: TokenUsage = { inputTokens: 0, outputTokens: 0 };
		const deadline = AbortSignal.timeout(turnTimeoutMs);

		for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
			const isLastRound = round === MAX_TOOL_ROUNDS - 1;
			const step: Step = { request, tools, messages, spentTokens: tokens, isLastRound, deadline };
			const response = await streamMessage(step);
			const toolUses = response.content.filter(isToolUse);

			text = textOf(response);
			tokens = addUsage(tokens, response.usage);
			// The whole content goes back, thinking and compaction blocks included and unchanged.
			messages.push({ role: 'assistant', content: response.content });

			// An answer, a decline or a cut-off reply: the turn ends with what came, and says which.
			if (response.stop_reason !== STOP_REASON.tool_use || toolUses.length === 0) {
				return { text, ending: endingOf(response.stop_reason), toolCalls, tokens, transcript: messages };
			}

			toolCalls.push(...toolUses.map((toolUse) => toolUse.name));

			const results = await Promise.all(toolUses.map((toolUse) => runTool(toolUse, request.tools, config.failureLog)));

			// The tools may have used up the time left: no new round starts past the deadline.
			if (deadline.aborted) {
				throw new AssistantFailedError('The turn ran past its time', tokens);
			}

			// All results in one message: split, the model learns to stop calling tools in parallel.
			messages.push({ role: 'user', content: results });
		}

		return { text, ending: CONVERSATION_ENDING.answered, toolCalls, tokens, transcript: messages };
	}

	async function streamMessage(step: Step): Promise<Anthropic.Beta.BetaMessage> {
		const stream = client.beta.messages.stream(paramsOf(step), { signal: step.deadline });
		const onProgress = step.request.onProgress;

		try {
			for await (const event of stream) {
				const toolName = toolStartedIn(event);
				const textDelta = textDeltaIn(event);

				if (toolName !== null) {
					onProgress?.({ kind: TURN_PROGRESS.tool, name: toolName });
				}

				if (textDelta !== null) {
					onProgress?.({ kind: TURN_PROGRESS.text, delta: textDelta });
				}
			}

			return await stream.finalMessage();
		} catch (error) {
			if (step.deadline.aborted) {
				throw new AssistantFailedError('The turn ran past its time', step.spentTokens, { cause: error });
			}

			throw translateProviderError(error, step.spentTokens);
		}
	}

	function paramsOf(step: Step): Anthropic.Beta.MessageCreateParamsStreaming {
		// Still listed on the last round, so the cached prefix holds; only their use is closed.
		const toolChoice: Anthropic.Beta.BetaToolChoice = step.isLastRound ? { type: 'none' } : { type: 'auto' };
		const outputSchema = step.request.outputSchema;
		// The default depth on Haiku, set here since it differs between models.
		const outputConfig: Anthropic.Beta.BetaOutputConfig =
			outputSchema === null ? { effort: 'medium' } : { effort: 'medium', format: { type: 'json_schema', schema: { ...outputSchema } } };
		const base: Anthropic.Beta.MessageCreateParamsStreaming = {
			model: config.model,
			max_tokens: MAX_OUTPUT_TOKENS,
			system: step.request.systemPrompt,
			tools: [...step.tools],
			tool_choice: toolChoice,
			messages: [...step.messages],
			output_config: outputConfig,
			// Tools, then the instructions, then the conversation: the first two never change, so later
			// rounds and turns read them from cache.
			cache_control: { type: 'ephemeral' },
			stream: true,
		};

		// Only a kept conversation grows past what a single question holds.
		if (step.request.transcript === null) {
			return base;
		}

		const compaction: Anthropic.Beta.BetaCompact20260112Edit = {
			type: 'compact_20260112',
			trigger: { type: 'input_tokens', value: COMPACTION_TRIGGER_TOKENS },
		};

		return { ...base, betas: [COMPACTION_BETA], context_management: { edits: [compaction] } };
	}

	return { isAvailable: true, converse };
}

// The tool a streamed event starts using, if it starts one.
function toolStartedIn(event: Anthropic.Beta.BetaRawMessageStreamEvent): string | null {
	if (event.type !== MODEL_STREAM_EVENT.content_block_start || event.content_block.type !== MODEL_BLOCK.tool_use) {
		return null;
	}

	return event.content_block.name;
}

// The piece of the answer's text a streamed event carries, if it carries one.
function textDeltaIn(event: Anthropic.Beta.BetaRawMessageStreamEvent): string | null {
	if (event.type !== MODEL_STREAM_EVENT.content_block_delta || event.delta.type !== MODEL_DELTA.text_delta) {
		return null;
	}

	return event.delta.text;
}

// The kept conversation, as this file wrote it: anything else is a row from another shape, which must
// not reach the provider.
function transcriptOf(transcript: ModelTranscript | null): ReadonlyArray<Message> {
	return (transcript ?? []).map((message) => {
		if (!isMessage(message)) {
			throw new Error('A kept conversation holds something that is not a message');
		}

		return message;
	});
}

function isMessage(value: unknown): value is Message {
	if (typeof value !== 'object' || value === null || !('role' in value) || !('content' in value)) {
		return false;
	}

	const hasContent = typeof value.content === 'string' || Array.isArray(value.content);

	return CONVERSATION_ROLES.has(value.role) && hasContent;
}

// The turn's context goes after the person's last message, as an operator message of its own: the
// system prompt before it stays the same, and cached, from one turn to the next.
function turnContextOf(request: ConversationRequest): ReadonlyArray<Message> {
	return request.turnContext === null ? [] : [{ role: 'system', content: request.turnContext }];
}

function toMessage(message: ConversationRequest['messages'][number]): Message {
	return { role: message.role, content: message.content };
}

/**
 * Runs one tool the model asked for. The model's input is untrusted: each tool validates it and
 * answers in words. A tool that throws is a fault of ours (the database, say): the model is told it
 * failed, so it can say so instead of guessing, and the cause goes to the logs.
 */
async function runTool(
	toolUse: Anthropic.Beta.BetaToolUseBlock,
	tools: ReadonlyArray<AssistantTool>,
	failureLog: FailureLog,
): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
	const tool = tools.find((candidate) => candidate.name === toolUse.name);

	if (tool === undefined) {
		return { type: 'tool_result', tool_use_id: toolUse.id, content: `There is no tool named ${toolUse.name}.`, is_error: true };
	}

	try {
		return { type: 'tool_result', tool_use_id: toolUse.id, content: await tool.run(toolUse.input) };
	} catch (error) {
		failureLog.warn({ err: error, tool: toolUse.name }, 'a tool of the assistant failed');

		return { type: 'tool_result', tool_use_id: toolUse.id, content: TOOL_FAILED, is_error: true };
	}
}

function toAnthropicTool(tool: AssistantTool): Anthropic.Beta.BetaTool {
	// strict: the model's arguments always match the schema's shape; the tool still checks values.
	return {
		name: tool.name,
		description: tool.description,
		input_schema: { ...tool.inputSchema, required: [...tool.inputSchema.required] },
		strict: true,
	};
}

// A decline under the provider's safety rules, an answer cut off at its length (or at the context's),
// or a whole answer.
function endingOf(stopReason: Anthropic.Beta.BetaStopReason | null): ConversationEnding {
	if (stopReason === STOP_REASON.refusal) {
		return CONVERSATION_ENDING.declined;
	}

	const isCutOff = stopReason === STOP_REASON.max_tokens || stopReason === STOP_REASON.model_context_window_exceeded;

	return isCutOff ? CONVERSATION_ENDING.cutOff : CONVERSATION_ENDING.answered;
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

function isToolUse(block: Anthropic.Beta.BetaContentBlock): block is Anthropic.Beta.BetaToolUseBlock {
	return block.type === MODEL_BLOCK.tool_use;
}

function textOf(message: Anthropic.Beta.BetaMessage): string {
	return message.content
		.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === MODEL_BLOCK.text)
		.map((block) => block.text)
		.join('\n\n')
		.trim();
}
