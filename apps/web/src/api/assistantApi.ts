import { API_PATHS, assistantReplySchema, type AssistantReply, type AssistantTurnRequest } from '@archeion/shared';

import { requestJson, type ApiResult } from './client';

// One turn: the whole conversation goes each time, since the API keeps none.
export function sendAssistantTurn(request: AssistantTurnRequest): Promise<ApiResult<AssistantReply>> {
	return requestJson({ method: 'POST', path: API_PATHS.assistantMessages, schema: assistantReplySchema, body: request });
}
