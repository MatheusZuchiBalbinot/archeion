import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	assistantReplySchema,
	assistantTurnRequestSchema,
	keptSummaryResponseSchema,
	nodeParamsSchema,
	summaryRequestSchema,
	summaryResponseSchema,
	type AssistantReply,
	type KeptSummaryResponse,
	type SummaryResponse,
} from '@archeion/shared';

import type { ReadKeptSummary } from '../../../application/assistant/readKeptSummary';
import type { RespondToAssistant } from '../../../application/assistant/respondToAssistant';
import type { SummarizeNode } from '../../../application/assistant/summarizeNode';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type AssistantRoutesOptions = {
	readonly respondToAssistant: RespondToAssistant;
	readonly summarizeNode: SummarizeNode;
	readonly readKeptSummary: ReadKeptSummary;
};

type TurnRoute = { Body: z.output<typeof assistantTurnRequestSchema> };
type SummaryRoute = { Params: z.output<typeof nodeParamsSchema>; Body: z.output<typeof summaryRequestSchema> };
type KeptSummaryRoute = { Params: z.output<typeof nodeParamsSchema>; Querystring: z.output<typeof summaryRequestSchema> };

/**
 * One turn of the assistant: the whole conversation in, the reply and the proposed changes out.
 * A POST that changes nothing on the drive: proposals are carried out by the person, through the
 * usual endpoints. And a summary of one item, a POST for being a paid call, not for changing
 * anything; the GET reads the one kept, with no call. Registered inside a session scope.
 */
export async function assistantRoutes(app: FastifyInstance, options: AssistantRoutesOptions): Promise<void> {
	const turnSchema = { body: assistantTurnRequestSchema, response: { 200: assistantReplySchema } };

	const summarySchema = { params: nodeParamsSchema, body: summaryRequestSchema, response: { 200: summaryResponseSchema } };
	const keptSummarySchema = { params: nodeParamsSchema, querystring: summaryRequestSchema, response: { 200: keptSummaryResponseSchema } };

	app.post<TurnRoute>(API_PATHS.assistantMessages, { schema: turnSchema, config: { rateLimit: RATE_LIMITS.assistant } }, handleTurn);
	app.post<SummaryRoute>(API_PATHS.nodeSummary, { schema: summarySchema, config: { rateLimit: RATE_LIMITS.summary } }, handleSummary);
	app.get<KeptSummaryRoute>(API_PATHS.nodeSummary, { schema: keptSummarySchema }, handleKeptSummary);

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

	async function handleKeptSummary(request: FastifyRequest<KeptSummaryRoute>): Promise<KeptSummaryResponse> {
		const { id: ownerId } = getCurrentUser(request);
		const summary = await options.readKeptSummary({ ownerId, nodeId: request.params.nodeId, language: request.query.language });

		return { summary };
	}
}
