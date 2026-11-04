import {
	API_PATHS,
	assistantReplySchema,
	fillApiPath,
	keptSummaryResponseSchema,
	summaryResponseSchema,
	type AssistantReply,
	type AssistantTurnRequest,
	type KeptSummaryResponse,
	type SummaryLanguage,
	type SummaryResponse,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

// One turn: the whole conversation goes each time, since the API keeps none.
export function sendAssistantTurn(request: AssistantTurnRequest): Promise<ApiResult<AssistantReply>> {
	return requestJson({ method: 'POST', path: API_PATHS.assistantMessages, schema: assistantReplySchema, body: request });
}

// A few lines on one item, in the person's language: a paid call, made only when they ask.
export function summarizeNode(nodeId: string, language: SummaryLanguage): Promise<ApiResult<SummaryResponse>> {
	const path = fillApiPath(API_PATHS.nodeSummary, { nodeId });

	return requestJson({ method: 'POST', path, schema: summaryResponseSchema, body: { language } });
}

// The summary made before, read without asking the model again.
export function getKeptSummary(nodeId: string, language: SummaryLanguage): Promise<ApiResult<KeptSummaryResponse>> {
	return getJson(fillApiPath(API_PATHS.nodeSummary, { nodeId }), keptSummaryResponseSchema, { language });
}
