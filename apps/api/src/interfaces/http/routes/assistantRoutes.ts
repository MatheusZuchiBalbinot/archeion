import { PassThrough } from 'node:stream';
import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	assistantConversationSchema,
	assistantTurnRequestSchema,
	HTTP_STATUS,
	keptSummaryResponseSchema,
	MIME_TYPE,
	nodeParamsSchema,
	STREAM_EVENT,
	summaryRequestSchema,
	summaryResponseSchema,
	type AssistantConversation,
	type AssistantStreamEvent,
	type KeptSummaryResponse,
	type SummaryResponse,
} from '@archeion/shared';

import type { TurnProgress } from '../../../application/ai/assistantModel';
import type { ConversationKey } from '../../../application/assistant/assistantConversations';
import type { ManageAssistantConversation } from '../../../application/assistant/manageAssistantConversation';
import type { ReadKeptSummary } from '../../../application/assistant/readKeptSummary';
import type { AssistantTurnInput, RespondToAssistant } from '../../../application/assistant/respondToAssistant';
import type { SummarizeNode } from '../../../application/assistant/summarizeNode';
import { CONVERSATION_SCOPE, TURN_PROGRESS } from '../../../constants/archeion';
import { isDemoAccount } from '../../../domain/users/demoAccount';
import { assertUnreachable } from '../../../lib/assertUnreachable';
import { errorBodyOf } from '../errorHandling';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser, getSessionId } from '../session';

export type AssistantRoutesOptions = {
	readonly respondToAssistant: RespondToAssistant;
	readonly manageAssistantConversation: ManageAssistantConversation;
	readonly summarizeNode: SummarizeNode;
	readonly readKeptSummary: ReadKeptSummary;
};

type TurnRoute = { Body: z.output<typeof assistantTurnRequestSchema> };
type SummaryRoute = { Params: z.output<typeof nodeParamsSchema>; Body: z.output<typeof summaryRequestSchema> };
type KeptSummaryRoute = { Params: z.output<typeof nodeParamsSchema>; Querystring: z.output<typeof summaryRequestSchema> };

// Tells a proxy in front (the demo's nginx) to pass each event on as it comes instead of holding it.
const NO_PROXY_BUFFERING = { 'x-accel-buffering': 'no' } as const;
// A turn can go quiet while the model thinks or a tool runs; the edge ends a response that sends
// nothing for half a minute or so. A comment line, which every reader of the stream skips, keeps it open.
const KEEP_ALIVE_MS = 15_000;
const KEEP_ALIVE = ': keep-alive\n\n';

/**
 * The assistant. A turn takes the person's new message and streams back, as server-sent events, the
 * answer as it is written, each tool the model uses, and at the end the reply with the proposed
 * changes, or the error that stopped it: the conversation itself is kept by the API. A POST that
 * changes nothing on the drive: proposals are carried out by the person, through the usual
 * endpoints. The conversation can be read back and started over. And a summary of one item, a POST
 * for being a paid call, not for changing anything; the GET reads the one kept, with no call.
 * Registered inside a session scope.
 */
export async function assistantRoutes(app: FastifyInstance, options: AssistantRoutesOptions): Promise<void> {
	const turnSchema = { body: assistantTurnRequestSchema };
	const conversationSchema = { response: { 200: assistantConversationSchema } };
	const summarySchema = { params: nodeParamsSchema, body: summaryRequestSchema, response: { 200: summaryResponseSchema } };
	const keptSummarySchema = { params: nodeParamsSchema, querystring: summaryRequestSchema, response: { 200: keptSummaryResponseSchema } };

	// Not compressed: a compressor holds the events back until it has enough to squeeze.
	app.post<TurnRoute>(API_PATHS.assistantMessages, { schema: turnSchema, compress: false, config: { rateLimit: RATE_LIMITS.assistant } }, handleTurn);
	app.get(API_PATHS.assistantConversation, { schema: conversationSchema }, handleConversation);
	app.delete(API_PATHS.assistantConversation, handleStartOver);
	app.post<SummaryRoute>(API_PATHS.nodeSummary, { schema: summarySchema, config: { rateLimit: RATE_LIMITS.summary } }, handleSummary);
	app.get<KeptSummaryRoute>(API_PATHS.nodeSummary, { schema: keptSummarySchema }, handleKeptSummary);

	// The response starts at once and the turn writes into it as it runs: past this point a failure
	// is an event of its own, since the status was already sent.
	async function handleTurn(request: FastifyRequest<TurnRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId, rootFolderId } = getCurrentUser(request);
		const events = new PassThrough();
		const turnInput: AssistantTurnInput = {
			ownerId,
			rootFolderId,
			scope: conversationKeyOf(request).scope,
			message: request.body.message,
			proposalOutcomes: request.body.proposalOutcomes,
			timeZone: request.body.timeZone,
			onProgress: (progress) => send(events, eventOf(progress)),
		};

		void streamTurn(turnInput, events, request.log);

		return reply.type(MIME_TYPE.eventStream).headers(NO_PROXY_BUFFERING).send(events);
	}

	async function streamTurn(input: AssistantTurnInput, events: PassThrough, log: FastifyBaseLogger): Promise<void> {
		const keepAlive = setInterval(() => events.write(KEEP_ALIVE), KEEP_ALIVE_MS);

		try {
			const turn = await options.respondToAssistant(input);
			const reply = { reply: turn.reply, proposals: [...turn.proposals], toolCalls: [...turn.toolCalls] };

			send(events, { type: STREAM_EVENT.reply, reply });
		} catch (error) {
			send(events, { type: STREAM_EVENT.error, ...errorBodyOf(error, log) });
		} finally {
			clearInterval(keepAlive);
			events.end();
		}
	}

	async function handleConversation(request: FastifyRequest): Promise<AssistantConversation> {
		const entries = await options.manageAssistantConversation.read(conversationKeyOf(request));

		return { entries: [...entries] };
	}

	async function handleStartOver(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
		await options.manageAssistantConversation.startOver(conversationKeyOf(request));

		return reply.code(HTTP_STATUS.noContent).send();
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

// The person's conversation; on the shared demonstration, the session's, so visitors never read each
// other's.
function conversationKeyOf(request: FastifyRequest): ConversationKey {
	const user = getCurrentUser(request);
	const scope = isDemoAccount(user) ? { kind: CONVERSATION_SCOPE.session, sessionId: getSessionId(request) } : { kind: CONVERSATION_SCOPE.account };

	return { ownerId: user.id, scope };
}

function eventOf(progress: TurnProgress): AssistantStreamEvent {
	switch (progress.kind) {
		case TURN_PROGRESS.text:
			return { type: STREAM_EVENT.text, delta: progress.delta };
		case TURN_PROGRESS.tool:
			return { type: STREAM_EVENT.tool, name: progress.name };
		default:
			return assertUnreachable(progress);
	}
}

// One server-sent event: a `data:` line of JSON and the blank line that ends it.
function send(events: PassThrough, event: AssistantStreamEvent): void {
	events.write(`data: ${JSON.stringify(event)}\n\n`);
}
