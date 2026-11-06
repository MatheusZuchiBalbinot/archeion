import {
	API_PATHS,
	assistantReplySchema,
	fillPath,
	keptSummaryResponseSchema,
	summaryResponseSchema,
	type AssistantReply,
	type AssistantTurnRequest,
	type KeptSummaryResponse,
	type NodeId,
	type SummaryLanguage,
	type SummaryResponse,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function keptSummaryQuery(nodeId: NodeId, language: SummaryLanguage): ApiQuery<KeptSummaryResponse> {
	return apiQuery(QUERY_KEYS.keptSummary(nodeId, language), () => getKeptSummary(nodeId, language));
}

// One turn: the whole conversation goes each time, since the API keeps none.
export function sendAssistantTurn(request: AssistantTurnRequest): Promise<ApiResult<AssistantReply>> {
	return requestJson({ method: 'POST', path: API_PATHS.assistantMessages, schema: assistantReplySchema, body: request });
}

// A few lines on one item, in the person's language: a paid call, made only when they ask.
export function summarizeNode(nodeId: NodeId, language: SummaryLanguage): Promise<ApiResult<SummaryResponse>> {
	const path = fillPath(API_PATHS.nodeSummary, { nodeId });

	return requestJson({ method: 'POST', path, schema: summaryResponseSchema, body: { language } });
}

// The summary made before, read without asking the model again.
export function getKeptSummary(nodeId: NodeId, language: SummaryLanguage): Promise<ApiResult<KeptSummaryResponse>> {
	return getJson(fillPath(API_PATHS.nodeSummary, { nodeId }), keptSummaryResponseSchema, { language });
}
