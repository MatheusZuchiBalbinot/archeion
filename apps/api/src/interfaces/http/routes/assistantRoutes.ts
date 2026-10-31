import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { API_PATHS, assistantReplySchema, assistantTurnRequestSchema, type AssistantReply } from '@archeion/shared';

import type { RespondToAssistant } from '../../../application/assistant/respondToAssistant';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type AssistantRoutesOptions = {
	readonly respondToAssistant: RespondToAssistant;
};

type TurnRoute = { Body: z.output<typeof assistantTurnRequestSchema> };

/**
 * One turn of the assistant: the whole conversation in, the reply and the proposed changes out.
 * A POST that changes nothing on the drive: proposals are carried out by the person, through the
 * usual endpoints. Registered inside a session scope.
 */
export async function assistantRoutes(app: FastifyInstance, options: AssistantRoutesOptions): Promise<void> {
	const turnSchema = { body: assistantTurnRequestSchema, response: { 200: assistantReplySchema } };

	app.post<TurnRoute>(API_PATHS.assistantMessages, { schema: turnSchema, config: { rateLimit: RATE_LIMITS.assistant } }, handleTurn);

	async function handleTurn(request: FastifyRequest<TurnRoute>): Promise<AssistantReply> {
		const { id: ownerId, rootFolderId } = getCurrentUser(request);
		const { messages, timeZone } = request.body;
		const turn = await options.respondToAssistant({ ownerId, rootFolderId, messages, timeZone });

		return { reply: turn.reply, proposals: [...turn.proposals], toolCalls: [...turn.toolCalls] };
	}
}
