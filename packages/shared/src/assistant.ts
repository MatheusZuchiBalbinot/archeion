import { z } from 'zod';

import { collectionIdSchema } from './collections';
import { nodeKindSchema } from './folders';
import { nodeIdSchema } from './ids';
import { literalsOf, type Literals } from './literals';
import { rewindItemIdsSchema } from './rewind';
import { ruleFileTypeSchema } from './rules';
import { nodeLocationSchema } from './views';

export type AssistantMessage = z.infer<typeof assistantMessageSchema>;

export type AssistantTurnRequest = z.input<typeof assistantTurnRequestSchema>;

export type AssistantProposal = z.infer<typeof assistantProposalSchema>;

export type AssistantNodeRef = z.infer<typeof assistantNodeRefSchema>;

export type AssistantFolderRef = z.infer<typeof assistantFolderRefSchema>;

export type AssistantReply = z.infer<typeof assistantReplySchema>;

// The whole conversation is sent every turn (the API keeps none), so its length bounds a turn's cost.
export const MAX_ASSISTANT_MESSAGES = 30;
export const MAX_ASSISTANT_MESSAGE_LENGTH = 4000;
// The most items one proposal may touch: enough to tidy a folder, few enough to read in a card.
export const MAX_ASSISTANT_PROPOSAL_ITEMS = 25;

const chatRoleSchema = z.enum(['user', 'assistant']);

export const CHAT_ROLE = literalsOf(chatRoleSchema.options);

const assistantMessageSchema = z.object({
	role: chatRoleSchema,
	content: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_LENGTH),
});

export const assistantTurnRequestSchema = z.object({
	// Ends with the person's message: that is what the turn answers.
	messages: z
		.array(assistantMessageSchema)
		.min(1)
		.max(MAX_ASSISTANT_MESSAGES)
		.refine((messages) => messages.at(-1)?.role === CHAT_ROLE.user, { message: 'The conversation must end with a message from the person' }),
	// The person's IANA time zone, from the browser, to read "yesterday" and show times right.
	timeZone: z.string().min(1).max(64).default('UTC'),
});

// An item a proposal acts on, as it was when proposed: the card names it without another request.
const assistantNodeRefSchema = z.object({ id: nodeIdSchema, name: z.string(), kind: nodeKindSchema });

// A folder as a destination; the root has an empty name, shown under its own label.
const assistantFolderRefSchema = nodeLocationSchema;

/**
 * A change the assistant prepared and never made. The web shows it as a card; confirming it calls
 * the same endpoints as the rest of the app, with their checks.
 */
export const assistantProposalSchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('createFolder'), reason: z.string(), parent: assistantFolderRefSchema, name: z.string() }),
	z.object({ kind: z.literal('rename'), reason: z.string(), node: assistantNodeRefSchema, newName: z.string() }),
	z.object({
		kind: z.literal('move'),
		reason: z.string(),
		nodes: z.array(assistantNodeRefSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS),
		destination: assistantFolderRefSchema,
	}),
	z.object({ kind: z.literal('trash'), reason: z.string(), nodes: z.array(assistantNodeRefSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS) }),
	z.object({
		kind: z.literal('addToCollection'),
		reason: z.string(),
		nodes: z.array(assistantNodeRefSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS),
		collection: z.object({ id: collectionIdSchema, name: z.string() }),
	}),
	// The folder and below back to a moment; `itemIds` is the plan as proposed, all a confirmation changes.
	z.object({
		kind: z.literal('rewind'),
		reason: z.string(),
		folder: assistantFolderRefSchema,
		at: z.iso.datetime(),
		itemIds: rewindItemIdsSchema,
	}),
	z.object({
		kind: z.literal('createRule'),
		reason: z.string(),
		nameContains: z.string(),
		fileType: ruleFileTypeSchema.nullable(),
		destination: assistantFolderRefSchema,
	}),
]);

export const PROPOSAL_KIND = {
	createFolder: 'createFolder',
	rename: 'rename',
	move: 'move',
	trash: 'trash',
	addToCollection: 'addToCollection',
	rewind: 'rewind',
	createRule: 'createRule',
} as const satisfies Literals<AssistantProposal['kind']>;

export const assistantReplySchema = z.object({
	reply: z.string(),
	proposals: z.array(assistantProposalSchema),
	// The tools the model called this turn, in order, so the person sees what it looked at.
	toolCalls: z.array(z.string()),
});

export type SummaryLanguage = z.infer<typeof summaryLanguageSchema>;

export type SummaryResponse = z.infer<typeof summaryResponseSchema>;

export type KeptSummaryResponse = z.infer<typeof keptSummaryResponseSchema>;

// The languages the app speaks: the summary comes in the person's.
export const summaryLanguageSchema = z.enum(['pt-BR', 'en']);

export const summaryRequestSchema = z.object({ language: summaryLanguageSchema });

// Plain text, a few lines; never HTML.
export const summaryResponseSchema = z.object({ summary: z.string() });

// The one made before, if any: null when the file was never summed up in that language.
export const keptSummaryResponseSchema = z.object({ summary: z.string().nullable() });
