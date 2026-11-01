import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	assistantReplySchema,
	assistantTurnRequestSchema,
	nodeParamsSchema,
	summaryRequestSchema,
	summaryResponseSchema,
	type AssistantReply,
	type SummaryResponse,
} from '@archeion/shared';

import type { RespondToAssistant } from '../../../application/assistant/respondToAssistant';
import type { SummarizeNode } from '../../../application/assistant/summarizeNode';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type AssistantRoutesOptions = {
	readonly respondToAssistant: RespondToAssistant;
	readonly summarizeNode: SummarizeNode;
};

type TurnRoute = { Body: z.output<typeof assistantTurnRequestSchema> };
type SummaryRoute = { Params: z.output<typeof nodeParamsSchema>; Body: z.output<typeof summaryRequestSchema> };

/**
 * One turn of the assistant: the whole conversation in, the reply and the proposed changes out.
 * A POST that changes nothing on the drive: proposals are carried out by the person, through the
 * usual endpoints. And a summary of one item, a POST for being a paid call, not for changing
 * anything. Registered inside a session scope.
 */
export async function assistantRoutes(app: FastifyInstance, options: AssistantRoutesOptions): Promise<void> {
	const turnSchema = { body: assistantTurnRequestSchema, response: { 200: assistantReplySchema } };

	const summarySchema = { params: nodeParamsSchema, body: summaryRequestSchema, response: { 200: summaryResponseSchema } };

	app.post<TurnRoute>(API_PATHS.assistantMessages, { schema: turnSchema, config: { rateLimit: RATE_LIMITS.assistant } }, handleTurn);
	app.post<SummaryRoute>(API_PATHS.nodeSummary, { schema: summarySchema, config: { rateLimit: RATE_LIMITS.summary } }, handleSummary);

	async function handleTurn(request: FastifyRequest<TurnRoute>): Promise<AssistantReply> {
		const { id: ownerId, rootFolderId } = getCurrentUser(request);
		const { messages, timeZone } = request.body;
		const turn = await options.respondToAssistant({ ownerId, rootFolderId, messages, timeZone });

		return { reply: turn.reply, proposals: [...turn.proposals], toolCalls: [...turn.toolCalls] };
	}

	async function handleSummary(request: FastifyRequest<SummaryRoute>): Promise<SummaryResponse> {
		const { id: ownerId } = getCurrentUser(request);
		const summary = await options.summarizeNode({ ownerId, nodeId: request.params.nodeId, language: request.body.language });

		return { summary };
	}
}
