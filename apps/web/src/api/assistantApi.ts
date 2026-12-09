import { z } from 'zod';

import {
	API_PATHS,
	assistantConversationSchema,
	assistantStreamEventSchema,
	fillPath,
	keptSummaryResponseSchema,
	STREAM_EVENT,
	summaryResponseSchema,
	type AssistantConversation,
	type AssistantReply,
	type AssistantStreamEvent,
	type AssistantTurnRequest,
	type KeptSummaryResponse,
	type NodeId,
	type SummaryLanguage,
	type SummaryResponse,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, streamEvents, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { assertUnreachable } from '@/lib/assertUnreachable';

// What the page shows while a turn runs: the words so far, and each tool as the model takes it up.
export type TurnProgressEvent = Extract<
	AssistantStreamEvent,
	{ type: typeof STREAM_EVENT.text | typeof STREAM_EVENT.tool }
>;

const noContentSchema = z.null();

export function keptSummaryQuery(nodeId: NodeId, language: SummaryLanguage): ApiQuery<KeptSummaryResponse> {
	return apiQuery(QUERY_KEYS.keptSummary(nodeId, language), () => getKeptSummary(nodeId, language));
}

// Kept by the API, to pick up where it was after a reload.
export function getAssistantConversation(): Promise<ApiResult<AssistantConversation>> {
	return getJson(API_PATHS.assistantConversation, assistantConversationSchema);
}

/**
 * The API keeps the conversation and streams back the answer as it is written, each tool it uses, then the reply. The
 * progress goes to `onProgress`; the reply, or why there is none, is the result.
 */
export async function streamAssistantTurn(
	request: AssistantTurnRequest,
	onProgress: (event: TurnProgressEvent) => void,
): Promise<ApiResult<AssistantReply>> {
	let outcome: ApiResult<AssistantReply> | null = null;

	function handleEvent(event: AssistantStreamEvent): void {
		switch (event.type) {
			case STREAM_EVENT.text:
			case STREAM_EVENT.tool:
				onProgress(event);

				return;
			case STREAM_EVENT.reply:
				outcome = { ok: true, data: event.reply };

				return;
			case STREAM_EVENT.error:
				outcome = { ok: false, error: event.error.code };

				return;
			default:
				assertUnreachable(event);
		}
	}

	const streamed = await streamEvents(
		{ path: API_PATHS.assistantMessages, body: request, schema: assistantStreamEventSchema },
		handleEvent,
	);

	if (!streamed.ok) {
		return streamed;
	}

	// A stream that ended with neither a reply nor an error was cut off on the way.
	return outcome ?? { ok: false, error: 'network_error' };
}

export function startAssistantConversationOver(): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: API_PATHS.assistantConversation, schema: noContentSchema });
}

// A paid call, made only when the person asks.
export function summarizeNode(nodeId: NodeId, language: SummaryLanguage): Promise<ApiResult<SummaryResponse>> {
	const path = fillPath(API_PATHS.nodeSummary, { nodeId });

	return requestJson({ method: 'POST', path, schema: summaryResponseSchema, body: { language } });
}

// Read without asking the model again.
function getKeptSummary(nodeId: NodeId, language: SummaryLanguage): Promise<ApiResult<KeptSummaryResponse>> {
	return getJson(fillPath(API_PATHS.nodeSummary, { nodeId }), keptSummaryResponseSchema, { language });
}
